# Shorts Video Factory

Reusable, zero-cost **9:16 vertical explainer video studio** (YouTube Shorts & Instagram Reels) powered by **HyperFrames**, **Three.js/WebGL**, **FFmpeg**, **faster-whisper**, and free local TTS (**Kokoro-82M** with automatic **`edge-tts`** fallback).

Every new video runs automatically inside `videos/<slug>/` according to the permanent rules in [AGENTS.md](AGENTS.md).

## Video Generation Prompt Template

Copy and paste this template into any new chat in this project:

```text
Create a new video in `videos/<slug>/` following `AGENTS.md`.
Visual style: Dark sci-fi HUD + [describe 3D/WebGL hero visual, e.g., 3D icy Europa with subsurface ocean cutaway].
Here is my exact script:
[Paste your script here]
```

## Default Output Specs

- **Format:** `1080×1920` (9:16 vertical), `30 fps`, H.264 (`libx264`, `yuv420p`), AAC `48 kHz` stereo, `+faststart`
- **Duration:** Max `180s` (default `90–120s` unless specified)
- **Audio Loudness:** `-14 LUFS` (TP `-1.0 dBTP`), free TTS only (`Kokoro-82M` → `edge-tts` fallback)
- **Visual Palette:** Dark sci-fi HUD (`#05070B` background, `#38BDF8` cyan, `#F59E0B` solar amber, `#F8FAFC` text) with offline procedural Three.js textures
- **Captions:** Animated word-by-word Shorts captions (`2–4` words/chunk, active word highlighted in `#F59E0B`, placed at `y = 1280px–1440px`) plus spelling-locked `.srt`
- **Safe Zones:** Top `>= 150px`, bottom `>= 420px`, right `>= 140px`, left `>= 60px`
- **Deliverables:** `videos/<slug>/output/<slug>_final.mp4` and `videos/<slug>/output/<slug>_subtitles.srt`

## Repository Layout

| Path | Purpose |
| --- | --- |
| `AGENTS.md` | Permanent workflow, specs, determinism rules, and quality gates |
| `.agents/environment.json` | Automatic session boot hook running `bash scripts/bootstrap_env.sh` |
| `.agents/skills/` | Checked-in HyperFrames core skills (`v0.10.82`) |
| `scripts/bootstrap_env.sh` | Idempotent installer for FFmpeg, HyperFrames, `.venv`, Kokoro models, and `three` |
| `scripts/generate_tts.py` | Local Kokoro-82M TTS (`edge-tts` fallback) + silence trim + `-14 LUFS` 48 kHz normalization |
| `scripts/transcribe_align.py` | `faster-whisper` (`small.en`, `int8`) aligned to ground-truth script spelling |
| `scripts/finalize_mp4.sh` | `ffprobe` validation and `+faststart` remux/normalization to Shorts specs |
| `shared/` | Reusable `safe_zones.css`, `captions.js`, and deterministic `prng.js` |
| `template/` | Base `1080×1920` @ `30 fps` HyperFrames + Three.js dark sci-fi HUD starter |
| `package.json` | Root npm manifest (`three`) synced into `template/assets/vendor/` |

## Setup

New Antigravity remote sessions automatically run `.agents/environment.json` (`bash scripts/bootstrap_env.sh`). To run it manually, execute `bash scripts/bootstrap_env.sh` from the repository root (pass `--dry-run` to preview checks without modifying files).
