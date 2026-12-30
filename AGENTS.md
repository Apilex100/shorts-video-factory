# Shorts Video Factory — Permanent Agent Instructions

This repository is a reusable, zero-cost vertical explainer video factory for YouTube Shorts and Instagram Reels powered by **HyperFrames** (v0.10+), **Three.js**, **FFmpeg**, **faster-whisper**, and local **Kokoro-82M** TTS (with automatic `edge-tts` fallback).

HyperFrames core skills are checked into `.agents/skills/` (`hyperframes`, `hyperframes-cli`, `hyperframes-registry`, `media-use`, `reverse-any-video`, `style-sampling`). Load `/hyperframes` and `/hyperframes-cli` before building or rendering compositions.

---

## Automatic Execution Rule

Whenever the user supplies a **topic, brief, or script** in this project, automatically execute the full `/hyperframes` video pipeline inside a new folder `videos/<slug>/` **without asking unnecessary setup questions**.

Only ask a question if the request is genuinely ambiguous on core factual scope or violates a constraint. Otherwise proceed straight from script → voiceover → alignment → composition → verification → final render.

---

## Default Output Specifications

- **Aspect Ratio & Resolution:** 9:16 vertical, `1080x1920`
- **Frame Rate:** `30 fps`
- **Video Codec:** H.264 (`libx264`, `yuv420p`)
- **Audio Codec & Loudness:** AAC, `48 kHz` stereo, normalized to `-14 LUFS` (TP `-1.0 dBTP`)
- **MP4 Web Optimization:** `+faststart` (`moov` atom before `mdat`)
- **Duration:** Max `180s`; default **`90–120s`** unless the user specifies otherwise

---

## Visual & Design Defaults

- **Palette (Dark Sci-Fi HUD):**
  - Background: `#05070B`
  - Primary Data / Cyan Accent: `#38BDF8`
  - Highlight / Solar Amber Accent: `#F59E0B`
  - Primary Text: `#F8FAFC`
  - Secondary / Muted Text: `#94A3B8`
- **Typography:** Use HyperFrames-bundled fonts (`Inter`, `JetBrains Mono`) so renders work fully offline with zero `@font-face` network fetches.
- **3D / WebGL:** Build hero visuals with Three.js using **offline-safe procedural offscreen Canvas textures** (`template/src/textures.js`). Never use external image URLs, CDNs, or CORS assets.
- **Strict Determinism:**
  - Drive all motion, camera trajectories, shaders, and HUD animations strictly from HyperFrames' seek time (`hf-seek` / `window.__hfThreeTime`) via `template/src/clock.js`.
  - **Forbidden:** `requestAnimationFrame`, `THREE.Clock`, `Date.now()`, `performance.now()`, `setTimeout`/`setInterval` as animation clocks, and unseeded `Math.random()`. Always use `createSeededRandom(seed)` (mulberry32).
  - Embed aligned transcript JSON directly inside `<script id="transcript-data" type="application/json">` in `index.html` so frame 0 renders synchronously with zero async race conditions.

---

## Mandatory 9:16 Safe Zones

Keep **all** visuals, hero framing, HUD badges, metric cards, and captions strictly clear of:
- **Top:** `150px` (`y < 150px`)
- **Bottom:** `420px` (`y > 1500px`)
- **Right:** `140px` (`x > 940px`, Reels/Shorts action icons)
- **Left:** `60px` (`x < 60px`)

Effective safe canvas: `x = 60px..940px` (`880px` wide) × `y = 150px..1500px` (`1350px` tall).
Use `template/src/safe-zones.js` (`data-show-safe-zones="true"` or `?safezones=1`) while inspecting layout; ensure it is `"false"` before the final render.

---

## Captions Standard

- **On-Screen Captions:** Animated word-by-word Shorts captions using `template/src/captions.js`:
  - **2–4 words per chunk**
  - Active spoken word highlighted in **`#F59E0B`** with subtle pop scale (`1.0 → 1.14 → 1.10`)
  - Strictly placed inside **`y = 1280px–1440px`** and `x = 60px..940px`
- **Sidecar Subtitles:** Generate a spelling-verified `.srt` file aligned against the ground-truth script via `scripts/transcribe_align.py` (exact script spelling for technical terms and numbers, exact Whisper timestamps).

---

## Standard Pipeline (`videos/<slug>/`)

1. **Scaffold Project:**
   ```bash
   mkdir -p "videos/<slug>/assets" "videos/<slug>/data" "videos/<slug>/output"
   cp -a template/. "videos/<slug>/"
   ```
   Ensure `videos/<slug>/assets/vendor/three.module.js` and `three.core.js` exist (synced automatically by `bash scripts/env-setup.sh`).

2. **Write Narration Script:**
   Save narration-only plain text to `videos/<slug>/data/script.txt` (aim for ~135–155 words/minute: ~210–300 words for a 90–120s Short; crisp hook in first 2s, strong payoff at the end).

3. **Generate Normalized Voiceover (`-14 LUFS`, 48 kHz stereo):**
   ```bash
   .venv/bin/python scripts/generate_audio.py \
     "videos/<slug>/data/script.txt" \
     -o "videos/<slug>/assets/voiceover.wav"
   ```
   Uses local Kokoro-82M (`models/kokoro/kokoro-v1.0.onnx`, default voice `am_michael`) with automatic fallback to `edge-tts` (`en-US-AndrewMultilingualNeural`). Trims dead edge silence while preserving natural internal pauses.

4. **Transcribe & Align Captions (`transcript.json` + `.srt`):**
   ```bash
   .venv/bin/python scripts/transcribe_align.py \
     "videos/<slug>/assets/voiceover.wav" \
     --script "videos/<slug>/data/script.txt" \
     --transcript "videos/<slug>/data/transcript.json" \
     --srt "videos/<slug>/output/<slug>_subtitles.srt"
   ```
   Uses `faster-whisper` (`small.en`, `int8`, `word_timestamps=True`) aligned to the ground-truth script.

5. **Author Composition:**
   - Set `data-duration` in `videos/<slug>/index.html` to match the voiceover duration (add ~0.25s tail pad if needed).
   - Wire `<audio id="voiceover" class="clip" src="assets/voiceover.wav" data-start="0" data-volume="1" data-track-index="2"></audio>`.
   - Inject `videos/<slug>/data/transcript.json` into `<script id="transcript-data" type="application/json">`.
   - Build bespoke topic-appropriate Three.js procedural scenes & HUD data visualizations synchronized to the narration beats.

6. **Mandatory Verification Before Final Render:**
   Run inside `videos/<slug>/` (or pass the directory path):
   ```bash
   npx hyperframes lint "videos/<slug>"
   npx hyperframes validate "videos/<slug>"
   npx hyperframes snapshot "videos/<slug>" --frames 9
   ```
   - Inspect every generated snapshot PNG (under `videos/<slug>/.hyperframes/artifacts/snapshots/`) to confirm:
     - WebGL canvas renders cleanly (no black/blank frames, textures visible, smooth motion across frames)
     - Nothing clips unsafe margins (`top 150px`, `bottom 420px`, `right 140px`, `left 60px`)
     - Captions stay cleanly inside `y = 1280px–1440px` with readable contrast
   - Note: in HyperFrames v0.10+, `validate` is an alias for `check`; if `validate` exits or warns, also run `npx hyperframes check "videos/<slug>" --json` and fix every error.

7. **Render Final Video:**
   ```bash
   npx hyperframes render "videos/<slug>" \
     --quality high \
     -o "videos/<slug>/output/<slug>_shorts_final.mp4"
   ```
   Verify H.264 `yuv420p`, `1080x1920`, `30 fps`, AAC `48 kHz`, `-14 LUFS`, and `+faststart`. If the rendered MP4 lacks `faststart` (moov at end) or differs from spec, remux with:
   ```bash
   ffmpeg -y -i in.mp4 -c:v libx264 -pix_fmt yuv420p -r 30 -c:a aac -ar 48000 -ac 2 -movflags +faststart out.mp4
   ```
   (Use `-c copy -movflags +faststart` if codecs/sample-rate/loudness already match.)

8. **Final `ffprobe` + Loudness + Faststart Check:**
   ```bash
   ffprobe -v error -show_entries format=duration,size -show_entries stream=codec_name,pix_fmt,width,height,r_frame_rate,sample_rate,channels -of json "videos/<slug>/output/<slug>_shorts_final.mp4"
   ffmpeg -v trace -i "videos/<slug>/output/<slug>_shorts_final.mp4" -f null - 2>&1 | grep -m2 -E "type:'moov'|type:'mdat'"
   ffmpeg -i "videos/<slug>/output/<slug>_shorts_final.mp4" -af ebur128=peak=true -f null - 2>&1 | tail -n 12
   ```

---

## Required Deliverables & Final Report

Save final files at:
- `videos/<slug>/output/<slug>_shorts_final.mp4`
- `videos/<slug>/output/<slug>_subtitles.srt`

Always report in the final response:
- Exact duration (seconds)
- Resolution & frame rate (`1080x1920`, `30 fps`)
- Measured integrated loudness (`LUFS`) & true peak (`dBTP`)
- Codec & `+faststart` status (`moov` before `mdat`)
- Exact paths to the final `.mp4` and `.srt` files

---

## Environment Setup

New Antigravity sessions automatically run `.agents/environment.json` → `bash scripts/env-setup.sh`, which idempotently verifies/installs Node.js >= 22.19, `ffmpeg`/`ffprobe`, global `hyperframes` CLI + headless Chromium, `.venv` (`kokoro-onnx`, `soundfile`, `edge-tts`, `faster-whisper`), Kokoro v1.0 models (`models/kokoro/`), and `template/` Three.js vendor files (`template/assets/vendor/`).
