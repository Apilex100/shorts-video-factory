#!/usr/bin/env python3
"""Transcribe voiceover with faster-whisper and align words against ground-truth script.

Preserves exact Whisper word timestamps while restoring exact ground-truth
spelling for technical terms, acronyms, and numbers. Outputs transcript.json
and subtitles.srt.
"""

from __future__ import annotations

import argparse
import difflib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Dict, List, Optional, Tuple


def log(msg: str) -> None:
    print(f"[transcribe_align] {msg}", file=sys.stderr)


def get_audio_duration(audio_path: Path) -> float:
    if not shutil.which("ffprobe"):
        return 0.0
    proc = subprocess.run(
        [
            "ffprobe", "-v", "error",
            "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1",
            str(audio_path),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    try:
        return float(proc.stdout.strip())
    except ValueError:
        return 0.0


def normalize_token(token: str) -> str:
    """Normalize a token for fuzzy sequence alignment."""
    cleaned = token.lower().replace("’", "'").replace("—", "-").replace("–", "-")
    cleaned = re.sub(r"[^a-z0-9']+", "", cleaned)
    cleaned = cleaned.strip("'")
    return cleaned


def tokenize_script(text: str) -> List[str]:
    """Split ground-truth script into display word tokens retaining punctuation."""
    flat = re.sub(r"\s+", " ", text.strip())
    if not flat:
        return []
    return flat.split(" ")


def _char_weight(token: str) -> float:
    n = len(normalize_token(token))
    return float(max(n, 1))


def align_script_to_whisper(
    script_tokens: List[str],
    whisper_words: List[Dict],
    total_duration: float,
) -> List[Dict]:
    """Align ground-truth script tokens onto Whisper word-level timestamps."""
    if not script_tokens:
        return [
            {
                "id": f"w{i}",
                "word": w["word"],
                "text": w["word"],
                "start": round(w["start"], 3),
                "end": round(w["end"], 3),
                "confidence": round(w.get("confidence", 0.0), 3),
            }
            for i, w in enumerate(whisper_words)
        ]

    if not whisper_words:
        step = total_duration / max(len(script_tokens), 1)
        return [
            {
                "id": f"w{i}",
                "word": tok,
                "text": tok,
                "start": round(i * step, 3),
                "end": round((i + 1) * step, 3),
                "confidence": 0.0,
            }
            for i, tok in enumerate(script_tokens)
        ]

    ref_norms = [normalize_token(t) for t in script_tokens]
    hyp_norms = [normalize_token(w["word"]) for w in whisper_words]

    matcher = difflib.SequenceMatcher(None, ref_norms, hyp_norms, autojunk=False)
    aligned: List[Optional[Dict]] = [None] * len(script_tokens)

    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            for offset in range(i2 - i1):
                w = whisper_words[j1 + offset]
                aligned[i1 + offset] = {
                    "word": script_tokens[i1 + offset],
                    "start": float(w["start"]),
                    "end": float(w["end"]),
                    "confidence": float(w.get("confidence", 1.0)),
                }
        elif tag == "replace":
            ref_count = i2 - i1
            hyp_count = j2 - j1
            if ref_count == hyp_count:
                for offset in range(ref_count):
                    w = whisper_words[j1 + offset]
                    aligned[i1 + offset] = {
                        "word": script_tokens[i1 + offset],
                        "start": float(w["start"]),
                        "end": float(w["end"]),
                        "confidence": float(w.get("confidence", 0.85)),
                    }
            else:
                span_start = float(whisper_words[j1]["start"])
                span_end = float(whisper_words[j2 - 1]["end"])
                if span_end <= span_start:
                    span_end = span_start + 0.05 * ref_count
                weights = [_char_weight(t) for t in script_tokens[i1:i2]]
                wsum = sum(weights) or float(ref_count)
                avg_conf = sum(float(whisper_words[j].get("confidence", 0.7)) for j in range(j1, j2)) / hyp_count
                cursor = span_start
                for offset, weight in enumerate(weights):
                    dur = (span_end - span_start) * (weight / wsum)
                    w_end = span_end if offset == ref_count - 1 else cursor + dur
                    aligned[i1 + offset] = {
                        "word": script_tokens[i1 + offset],
                        "start": cursor,
                        "end": w_end,
                        "confidence": avg_conf,
                    }
                    cursor = w_end
        elif tag in ("delete", "insert"):
            continue

    # Interpolate any missing ('delete') ground-truth tokens smoothly between neighbors.
    idx = 0
    n = len(aligned)
    while idx < n:
        if aligned[idx] is not None:
            idx += 1
            continue
        run_start = idx
        while idx < n and aligned[idx] is None:
            idx += 1
        run_end = idx

        left_t = aligned[run_start - 1]["end"] if run_start > 0 and aligned[run_start - 1] else 0.0
        right_t = (
            aligned[run_end]["start"]
            if run_end < n and aligned[run_end]
            else max(total_duration, left_t + 0.15 * (run_end - run_start))
        )
        if right_t <= left_t:
            right_t = left_t + 0.05 * (run_end - run_start)

        weights = [_char_weight(t) for t in script_tokens[run_start:run_end]]
        wsum = sum(weights) or float(run_end - run_start)
        cursor = left_t
        for offset, weight in enumerate(weights):
            dur = (right_t - left_t) * (weight / wsum)
            w_end = right_t if offset == (run_end - run_start - 1) else cursor + dur
            aligned[run_start + offset] = {
                "word": script_tokens[run_start + offset],
                "start": cursor,
                "end": w_end,
                "confidence": 0.5,
            }
            cursor = w_end

    # Enforce monotonic, bounded timestamps.
    result: List[Dict] = []
    max_t = max(total_duration, 0.0) if total_duration > 0 else float("inf")
    prev_end = 0.0
    for i, item in enumerate(aligned):
        assert item is not None
        start = max(prev_end, min(item["start"], max_t))
        end = max(start, min(item["end"], max_t))
        if end == start and max_t > start:
            end = min(start + 0.04, max_t)
        prev_end = end
        result.append(
            {
                "id": f"w{i}",
                "word": item["word"],
                "text": item["word"],
                "start": round(start, 3),
                "end": round(end, 3),
                "confidence": round(item["confidence"], 3),
            }
        )
    return result


def build_cues(
    words: List[Dict],
    max_words: int = 4,
    max_chars: int = 32,
    pause_break: float = 0.45,
) -> List[Dict]:
    """Group aligned words into punchy vertical-video caption cues (2-4 words)."""
    cues: List[Dict] = []
    buf: List[Dict] = []

    def flush() -> None:
        if not buf:
            return
        cues.append(
            {
                "id": len(cues),
                "start": buf[0]["start"],
                "end": buf[-1]["end"],
                "text": " ".join(w["word"] for w in buf),
                "word_ids": [w["id"] for w in buf],
            }
        )
        buf.clear()

    for w in words:
        if buf:
            gap = w["start"] - buf[-1]["end"]
            proj_chars = len(" ".join(x["word"] for x in buf)) + 1 + len(w["word"])
            if len(buf) >= max_words or proj_chars > max_chars or gap >= pause_break:
                flush()
        buf.append(w)
        if re.search(r"[.?!…][\"'”’)]*$", w["word"]):
            flush()

    flush()
    return cues


def format_srt_time(seconds: float) -> str:
    ms_total = max(0, int(round(seconds * 1000.0)))
    hours, rem = divmod(ms_total, 3600000)
    minutes, rem = divmod(rem, 60000)
    secs, ms = divmod(rem, 1000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{ms:03d}"


def write_srt(cues: List[Dict], srt_path: Path) -> None:
    lines: List[str] = []
    for idx, cue in enumerate(cues, start=1):
        lines.append(str(idx))
        lines.append(f"{format_srt_time(cue['start'])} --> {format_srt_time(cue['end'])}")
        lines.append(cue["text"])
        lines.append("")
    srt_path.parent.mkdir(parents=True, exist_ok=True)
    srt_path.write_text("\n".join(lines), encoding="utf-8")


def decode_audio_ffmpeg(audio_path: Path, sample_rate: int = 16000):
    """Decode audio to mono float32 PCM via ffmpeg, avoiding PyAV version drift."""
    import numpy as np

    if not shutil.which("ffmpeg"):
        raise RuntimeError("ffmpeg is required on PATH to decode audio for Whisper.")

    proc = subprocess.run(
        [
            "ffmpeg", "-v", "error",
            "-i", str(audio_path),
            "-f", "f32le",
            "-acodec", "pcm_f32le",
            "-ac", "1",
            "-ar", str(sample_rate),
            "pipe:1",
        ],
        capture_output=True,
        check=True,
    )
    return np.frombuffer(proc.stdout, dtype=np.float32).copy()


def parse_terms(raw_terms: str) -> List[str]:
    """Parse comma-separated spelling-lock terms preserving order and casing."""
    seen = set()
    terms: List[str] = []
    for part in re.split(r",(?!(?:\d{3}(?:\D|$)))", raw_terms):
        term = re.sub(r"\s+", " ", part.strip())
        if not term:
            continue
        key = term.lower()
        if key not in seen:
            seen.add(key)
            terms.append(term)
    return terms


def _replace_with_edge_punct(original: str, canonical: str) -> str:
    """Keep leading/trailing punctuation around a token while enforcing canonical spelling."""
    match = re.match(r"^([^A-Za-z0-9%$°µ+−-]*)(.*?)([^A-Za-z0-9%$°µ+−-]*)$", original)
    if not match:
        return canonical
    lead, _core, trail = match.groups()
    return f"{lead}{canonical}{trail}"


def apply_spelling_lock(words: List[Dict], terms: List[str]) -> int:
    """Enforce exact casing/spelling for single- and multi-word locked terms in aligned words."""
    if not words or not terms:
        return 0

    # Sort longest multi-word phrases first so specific phrases win over shorter tokens.
    parsed = []
    for term in terms:
        parts = term.split(" ")
        norm_parts = [normalize_token(p) for p in parts]
        if any(norm_parts):
            parsed.append((len(parts), parts, norm_parts))
    parsed.sort(key=lambda item: item[0], reverse=True)

    word_norms = [normalize_token(w["word"]) for w in words]
    updates = 0

    for length, canon_parts, norm_parts in parsed:
        if length > len(words):
            continue
        for i in range(len(words) - length + 1):
            if word_norms[i : i + length] == norm_parts:
                for offset in range(length):
                    old_val = words[i + offset]["word"]
                    new_val = _replace_with_edge_punct(old_val, canon_parts[offset])
                    if new_val != old_val:
                        words[i + offset]["word"] = new_val
                        words[i + offset]["text"] = new_val
                        updates += 1

    return updates


def transcribe_whisper(
    audio_path: Path,
    model_name: str,
    device: str,
    compute_type: str,
    initial_prompt: Optional[str] = None,
) -> Tuple[List[Dict], float, str]:
    from faster_whisper import WhisperModel

    log(f"Loading faster-whisper model '{model_name}' ({device}, {compute_type})...")
    audio_np = decode_audio_ffmpeg(audio_path, sample_rate=16000)
    model = WhisperModel(model_name, device=device, compute_type=compute_type)
    transcribe_kwargs = {
        "word_timestamps": True,
        "vad_filter": False,
        "beam_size": 5,
        "condition_on_previous_text": True,
    }
    if initial_prompt:
        transcribe_kwargs["initial_prompt"] = initial_prompt
    segments, info = model.transcribe(audio_np, **transcribe_kwargs)

    words: List[Dict] = []
    raw_texts: List[str] = []
    for seg in segments:
        if seg.text:
            raw_texts.append(seg.text.strip())
        if seg.words:
            for w in seg.words:
                tok = w.word.strip()
                if not tok:
                    continue
                words.append(
                    {
                        "word": tok,
                        "start": float(w.start),
                        "end": float(w.end),
                        "confidence": float(getattr(w, "probability", 1.0)),
                    }
                )

    duration = float(getattr(info, "duration", 0.0) or 0.0)
    return words, duration, " ".join(raw_texts)


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Transcribe and align voiceover to ground-truth script.")
    p.add_argument("--audio", type=Path, required=True, help="Path to normalized voiceover audio file.")
    p.add_argument("--script", type=Path, required=True, help="Path to ground-truth script text file.")
    p.add_argument(
        "--terms",
        default="",
        help="Optional comma-separated spelling-lock terms (e.g. 'Europa,LiDAR,1,000 km').",
    )
    p.add_argument("--out-json", type=Path, required=True, help="Output path for word-level transcript.json.")
    p.add_argument("--out-srt", type=Path, required=True, help="Output path for spelling-locked subtitles.srt.")
    p.add_argument("--model", default="small.en", help="faster-whisper model name (default: small.en).")
    p.add_argument("--device", default="cpu", help="Inference device (default: cpu).")
    p.add_argument("--compute-type", default="int8", help="Compute precision (default: int8).")
    p.add_argument("--max-words-per-cue", type=int, default=4, help="Max words per caption cue (default: 4).")
    p.add_argument("--max-chars-per-cue", type=int, default=32, help="Max characters per caption cue (default: 32).")
    return p.parse_args()


def main() -> int:
    args = parse_args()
    if not args.audio.is_file():
        log(f"Audio file not found: {args.audio}")
        return 1
    if not args.script.is_file():
        log(f"Script file not found: {args.script}")
        return 1

    transcript_path = args.out_json.resolve()
    srt_path = args.out_srt.resolve()

    script_text = args.script.read_text(encoding="utf-8").strip()
    script_tokens = tokenize_script(script_text)
    locked_terms = parse_terms(args.terms)
    initial_prompt = ", ".join(locked_terms) if locked_terms else None

    whisper_words, whisper_dur, raw_text = transcribe_whisper(
        audio_path=args.audio,
        model_name=args.model,
        device=args.device,
        compute_type=args.compute_type,
        initial_prompt=initial_prompt,
    )
    ffprobe_dur = get_audio_duration(args.audio)
    total_duration = max(whisper_dur, ffprobe_dur)

    aligned_words = align_script_to_whisper(script_tokens, whisper_words, total_duration)
    term_updates = apply_spelling_lock(aligned_words, locked_terms)
    cues = build_cues(
        aligned_words,
        max_words=args.max_words_per_cue,
        max_chars=args.max_chars_per_cue,
    )

    payload = {
        "duration": round(total_duration, 3),
        "model": args.model,
        "compute_type": args.compute_type,
        "aligned_to_script": bool(script_tokens),
        "locked_terms": locked_terms,
        "term_updates": term_updates,
        "text": " ".join(w["word"] for w in aligned_words) if aligned_words else raw_text,
        "whisper_raw_word_count": len(whisper_words),
        "word_count": len(aligned_words),
        "words": aligned_words,
        "segments": cues,
    }

    transcript_path.parent.mkdir(parents=True, exist_ok=True)
    transcript_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    write_srt(cues, srt_path)

    print(
        json.dumps(
            {
                "transcript": str(transcript_path),
                "srt": str(srt_path),
                "duration": payload["duration"],
                "word_count": payload["word_count"],
                "cue_count": len(cues),
                "aligned_to_script": payload["aligned_to_script"],
                "locked_terms": locked_terms,
                "term_updates": term_updates,
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
