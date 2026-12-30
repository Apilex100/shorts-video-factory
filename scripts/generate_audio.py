#!/usr/bin/env python3
"""Generate normalized narration audio using Kokoro-82M (local ONNX) with edge-tts fallback.

Outputs broadcast-ready 48 kHz stereo audio normalized to -14 LUFS via two-pass
FFmpeg loudnorm, trimming dead leading/trailing silence while keeping all
internal natural pauses intact.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import List, Tuple

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_MODELS_DIR = REPO_ROOT / "models" / "kokoro"
DEFAULT_KOKORO_VOICES = ("am_michael", "am_adam", "am_fenrir", "af_heart")
DEFAULT_EDGE_VOICE = "en-US-AndrewMultilingualNeural"


def log(msg: str) -> None:
    print(f"[generate_audio] {msg}", file=sys.stderr)


def split_into_chunks(text: str, max_chars: int = 320) -> List[Tuple[str, float]]:
    """Split narration text into sentence/paragraph chunks with trailing pause seconds."""
    cleaned = text.replace("\r\n", "\n").replace("\r", "\n").strip()
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n+", cleaned) if p.strip()]
    chunks: List[Tuple[str, float]] = []

    for p_idx, para in enumerate(paragraphs):
        para_flat = re.sub(r"\s+", " ", para)
        sentences = [s.strip() for s in re.split(r"(?<=[.!?…])\s+", para_flat) if s.strip()]
        buf = ""
        for s_idx, sent in enumerate(sentences):
            if len(sent) > max_chars:
                if buf:
                    chunks.append((buf, 0.16))
                    buf = ""
                # Split very long sentences at clause boundaries.
                parts = [pt.strip() for pt in re.split(r"(?<=[,;:])\s+", sent) if pt.strip()]
                sub = ""
                for pt in parts:
                    candidate = f"{sub} {pt}".strip() if sub else pt
                    if len(candidate) <= max_chars:
                        sub = candidate
                    else:
                        if sub:
                            chunks.append((sub, 0.12))
                        sub = pt
                if sub:
                    pause = 0.36 if (s_idx == len(sentences) - 1 and p_idx < len(paragraphs) - 1) else 0.18
                    chunks.append((sub, pause))
                continue

            candidate = f"{buf} {sent}".strip() if buf else sent
            if len(candidate) <= max_chars:
                buf = candidate
            else:
                chunks.append((buf, 0.16))
                buf = sent

        if buf:
            pause = 0.36 if p_idx < len(paragraphs) - 1 else 0.0
            chunks.append((buf, pause))

    return chunks


def synth_kokoro(
    text: str,
    raw_wav: Path,
    models_dir: Path,
    voice: str,
    speed: float,
    lang: str,
) -> Tuple[str, str]:
    """Synthesize speech using local kokoro-onnx model files."""
    model_path = models_dir / "kokoro-v1.0.onnx"
    voices_path = models_dir / "voices-v1.0.bin"
    if not model_path.is_file() or not voices_path.is_file():
        raise FileNotFoundError(
            f"Kokoro model files missing in {models_dir} "
            f"(expected kokoro-v1.0.onnx and voices-v1.0.bin)"
        )

    import numpy as np
    import soundfile as sf
    from kokoro_onnx import Kokoro

    kokoro = Kokoro(str(model_path), str(voices_path))
    available = set(kokoro.get_voices())

    selected_voice = voice
    if selected_voice not in available:
        for fallback in DEFAULT_KOKORO_VOICES:
            if fallback in available:
                log(f"Voice '{selected_voice}' unavailable; using '{fallback}'")
                selected_voice = fallback
                break
        else:
            selected_voice = sorted(available)[0]

    chunks = split_into_chunks(text)
    if not chunks:
        raise ValueError("Input narration text is empty.")

    segments: List[np.ndarray] = []
    sample_rate = 24000
    for idx, (chunk_text, pause_sec) in enumerate(chunks):
        log(f"Kokoro chunk {idx + 1}/{len(chunks)} ({len(chunk_text)} chars)")
        samples, sr = kokoro.create(chunk_text, voice=selected_voice, speed=speed, lang=lang)
        sample_rate = int(sr)
        arr = np.asarray(samples, dtype=np.float32)
        if arr.ndim > 1:
            arr = arr.mean(axis=1)
        segments.append(arr)
        if pause_sec > 0 and idx < len(chunks) - 1:
            segments.append(np.zeros(int(sample_rate * pause_sec), dtype=np.float32))

    audio = np.concatenate(segments) if segments else np.zeros(sample_rate, dtype=np.float32)
    sf.write(str(raw_wav), audio, sample_rate, subtype="PCM_16")
    return "kokoro-onnx", selected_voice


def synth_edge_tts(text: str, raw_mp3: Path, voice: str, rate_pct: int = 0) -> Tuple[str, str]:
    """Synthesize speech using edge-tts as automatic fallback."""
    import edge_tts

    rate = f"{rate_pct:+d}%"

    async def _run() -> None:
        comm = edge_tts.Communicate(text=text, voice=voice, rate=rate)
        await comm.save(str(raw_mp3))

    asyncio.run(_run())
    return "edge-tts", voice


def _extract_loudnorm_json(stderr: str) -> dict | None:
    matches = re.findall(r"\{[^{}]*\"input_i\"[^{}]*\}", stderr, flags=re.DOTALL)
    if not matches:
        return None
    try:
        data = json.loads(matches[-1])
        if str(data.get("input_i", "")).lower() in ("-inf", "inf", "nan"):
            return None
        return data
    except json.JSONDecodeError:
        return None


def _codec_args_for_output(output_path: Path) -> List[str]:
    ext = output_path.suffix.lower()
    if ext == ".wav":
        return ["-c:a", "pcm_s16le"]
    if ext in (".m4a", ".aac", ".mp4"):
        return ["-c:a", "aac", "-b:a", "192k"]
    if ext == ".mp3":
        return ["-c:a", "libmp3lame", "-b:a", "192k"]
    return ["-c:a", "pcm_s16le"]


def normalize_audio(
    input_audio: Path,
    output_audio: Path,
    target_lufs: float = -14.0,
    true_peak: float = -1.0,
    lra: float = 11.0,
    silence_db: float = -45.0,
) -> dict:
    """Trim dead leading/trailing silence (preserving internal pauses) and normalize to -14 LUFS."""
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        raise RuntimeError("ffmpeg and ffprobe must be installed and on PATH.")

    output_audio.parent.mkdir(parents=True, exist_ok=True)
    trim_filter = (
        f"silenceremove=start_periods=1:start_duration=0.04:start_silence=0.04:"
        f"start_threshold={silence_db}dB,"
        f"areverse,"
        f"silenceremove=start_periods=1:start_duration=0.04:start_silence=0.06:"
        f"start_threshold={silence_db}dB,"
        f"areverse"
    )

    with tempfile.TemporaryDirectory(prefix="svf_audio_") as tmpdir:
        trimmed = Path(tmpdir) / "trimmed.wav"
        subprocess.run(
            [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-i", str(input_audio),
                "-af", trim_filter,
                "-ar", "48000", "-ac", "2", "-c:a", "pcm_s24le",
                str(trimmed),
            ],
            check=True,
        )

        # Fallback to untrimmed input if aggressive trim yielded empty audio.
        source_for_norm = trimmed
        dur_check = get_duration(trimmed)
        if dur_check < 0.05:
            log("Warning: trimmed audio < 0.05s; falling back to untrimmed input.")
            source_for_norm = input_audio

        # Pass 1: measure loudness
        p1 = subprocess.run(
            [
                "ffmpeg", "-y", "-hide_banner",
                "-i", str(source_for_norm),
                "-af", f"loudnorm=I={target_lufs}:TP={true_peak}:LRA={lra}:print_format=json",
                "-f", "null", "-",
            ],
            capture_output=True,
            text=True,
            check=True,
        )
        measured = _extract_loudnorm_json(p1.stderr)

        if measured:
            norm_filter = (
                f"loudnorm=I={target_lufs}:TP={true_peak}:LRA={lra}:"
                f"measured_I={measured['input_i']}:"
                f"measured_TP={measured['input_tp']}:"
                f"measured_LRA={measured['input_lra']}:"
                f"measured_thresh={measured['input_thresh']}:"
                f"offset={measured['target_offset']}:"
                f"linear=true:print_format=json"
            )
        else:
            log("Pass-1 loudness measurement unavailable; using single-pass loudnorm.")
            norm_filter = f"loudnorm=I={target_lufs}:TP={true_peak}:LRA={lra}:print_format=json"

        # Pass 2: apply normalization, resample 48 kHz stereo
        p2 = subprocess.run(
            [
                "ffmpeg", "-y", "-hide_banner",
                "-i", str(source_for_norm),
                "-af", norm_filter,
                "-ar", "48000", "-ac", "2",
                *_codec_args_for_output(output_audio),
                str(output_audio),
            ],
            capture_output=True,
            text=True,
            check=True,
        )
        final_stats = _extract_loudnorm_json(p2.stderr) or {}

    return {
        "duration": round(get_duration(output_audio), 3),
        "sample_rate": 48000,
        "channels": 2,
        "target_lufs": target_lufs,
        "measured_output_lufs": final_stats.get("output_i"),
        "measured_output_tp": final_stats.get("output_tp"),
    }


def get_duration(path: Path) -> float:
    proc = subprocess.run(
        [
            "ffprobe", "-v", "error",
            "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    val = proc.stdout.strip()
    return float(val) if val else 0.0


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Generate -14 LUFS 48kHz stereo narration audio.")
    p.add_argument("input_text", type=Path, help="Path to narration script text file.")
    p.add_argument("-o", "--output", type=Path, default=None, help="Output audio path (.wav/.m4a/.mp3).")
    p.add_argument("--voice", default="am_michael", help="Kokoro voice ID (default: am_michael).")
    p.add_argument("--edge-voice", default=DEFAULT_EDGE_VOICE, help=f"Fallback edge-tts voice (default: {DEFAULT_EDGE_VOICE}).")
    p.add_argument("--speed", type=float, default=1.0, help="Speech speed multiplier for Kokoro (default: 1.0).")
    p.add_argument("--lang", default="en-us", help="Kokoro phonemizer language code (default: en-us).")
    p.add_argument("--models-dir", type=Path, default=DEFAULT_MODELS_DIR, help="Directory containing Kokoro ONNX models.")
    p.add_argument("--engine", choices=("auto", "kokoro", "edge-tts"), default="auto", help="TTS engine selection.")
    p.add_argument("--target-lufs", type=float, default=-14.0, help="Integrated loudness target in LUFS.")
    p.add_argument("--keep-raw", type=Path, default=None, help="Optional path to save raw unnormalized audio.")
    return p.parse_args()


def main() -> int:
    args = parse_args()
    if not args.input_text.is_file():
        log(f"Input file not found: {args.input_text}")
        return 1

    text = args.input_text.read_text(encoding="utf-8").strip()
    if not text:
        log("Input narration file is empty.")
        return 1

    output_path = args.output or args.input_text.with_name("voiceover.wav")
    output_path = output_path.resolve()

    with tempfile.TemporaryDirectory(prefix="svf_tts_") as tmpdir:
        tmp = Path(tmpdir)
        raw_audio: Path | None = None
        engine_used = ""
        voice_used = ""

        if args.engine in ("auto", "kokoro"):
            raw_wav = tmp / "raw_kokoro.wav"
            try:
                engine_used, voice_used = synth_kokoro(
                    text=text,
                    raw_wav=raw_wav,
                    models_dir=args.models_dir,
                    voice=args.voice,
                    speed=args.speed,
                    lang=args.lang,
                )
                raw_audio = raw_wav
            except Exception as exc:
                if args.engine == "kokoro":
                    log(f"Kokoro synthesis failed: {exc}")
                    return 1
                log(f"Kokoro unavailable/failed ({exc}); falling back to edge-tts ({args.edge_voice}).")

        if raw_audio is None:
            raw_mp3 = tmp / "raw_edge.mp3"
            rate_pct = int(round((args.speed - 1.0) * 100))
            engine_used, voice_used = synth_edge_tts(
                text=text,
                raw_mp3=raw_mp3,
                voice=args.edge_voice,
                rate_pct=rate_pct,
            )
            raw_audio = raw_mp3

        if args.keep_raw:
            args.keep_raw.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(raw_audio, args.keep_raw)

        stats = normalize_audio(
            input_audio=raw_audio,
            output_audio=output_path,
            target_lufs=args.target_lufs,
        )

    result = {
        "output": str(output_path),
        "engine": engine_used,
        "voice": voice_used,
        **stats,
    }
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
