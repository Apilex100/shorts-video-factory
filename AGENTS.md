# Shorts Video Factory — Permanent Studio Instructions

This repository is a reusable, turnkey vertical video production studio (YouTube Shorts & Instagram Reels) powered by **HyperFrames** (v0.10+), **Three.js/WebGL**, **FFmpeg**, **faster-whisper**, and free local TTS (**Kokoro-82M** with automatic **`edge-tts`** fallback).

HyperFrames core skills are stored in `.agents/skills/` (`hyperframes`, `hyperframes-cli`, `hyperframes-registry`, `media-use`, `reverse-any-video`, `style-sampling`) and auto-discovered in every Remote Agents conversation. Load `/hyperframes` and `/hyperframes-cli` before authoring or rendering compositions. See `STACK_CONTRACT.md` for the concise supported/unsupported capability mirror.

---

## Automatic Execution Rule

Whenever the user supplies a **script or topic brief** in this project, automatically run the full pipeline inside `videos/<slug>/` without asking unnecessary setup questions, producing an upload-ready **9:16 MP4 + `.srt` file**.

Only ask a question if the request is genuinely ambiguous on core factual scope or violates a hard constraint.

**Dependency Policy:** Do **not** run ad-hoc `npm install` of heavy unrelated packages. Treat any missing runtime dependency as an update to `scripts/bootstrap_env.sh`.

---

## Folder Convention (`videos/<slug>/`)

Every new video project lives in `videos/<slug>/`:

```text
videos/<slug>/
├── script.txt                    # Exact ground-truth narration text
├── index.html                    # HyperFrames + Three.js root composition
├── assets/
│   ├── voiceover.wav             # Normalized -14 LUFS, 48 kHz stereo narration
│   ├── transcript.json           # Spelling-locked word-level timestamps
│   └── vendor/                   # Local Three.js ESM bundle (copied from template/)
├── shared/                       # Copied from repo shared/ (safe_zones.css, captions.js, prng.js)
├── src/ & styles/                # Scene modules, textures, clock, HUD CSS
└── output/
    ├── <slug>_final.mp4          # Final upload-ready 9:16 MP4 (+faststart)
    └── <slug>_subtitles.srt      # Spelling-locked sidecar subtitles
```

---

## Default Output Specifications

- **Resolution & Frame Rate:** `1080x1920` (9:16 vertical), `30 fps`
- **Video Codec:** H.264 (`libx264`, `yuv420p`)
- **Audio Codec & Loudness:** AAC, `48 kHz` stereo, `-14 LUFS` (TP `-1.0 dBTP`), free TTS only (never paid APIs)
- **Web Streaming:** `+faststart` (`moov` atom before `mdat`)
- **Duration:** Max `180s`; default **`90–120s`** unless the user specifies otherwise
- **Visual Palette (Dark Sci-Fi HUD):** Background `#05070B`, cyan data `#38BDF8`, solar amber highlights `#F59E0B`, primary text `#F8FAFC`, muted text `#94A3B8`
- **Fonts:** HyperFrames-bundled fonts (`Inter`, `JetBrains Mono`) so renders work offline with zero network font fetches.

---

## Mandatory Safe Zones & Captions

- **Safe Margins (`shared/safe_zones.css`):** Keep all visuals, HUD text, numbers, and captions clear of:
  - Top `>= 150px` (`y < 150px`)
  - Bottom `>= 420px` (`y > 1500px`)
  - Right `>= 140px` (`x > 940px`)
  - Left `>= 60px` (`x < 60px`)
  - Toggle `.debug-safe-zones` on `#root` (or `data-show-safe-zones="true"` / `?safezones=1`) during inspection; turn off before final render.
- **Captions (`shared/captions.js`):** Animated word-by-word Shorts captions reading `transcript.json`:
  - `2–4` words per chunk
  - Active spoken word highlighted in solar amber `#F59E0B` with subtle pop scale inside a dark translucent pill
  - Positioned in the lower-middle safe zone at **`y = 1280px–1440px`**
  - Embed aligned `transcript.json` into `<script id="transcript-data" type="application/json">` for zero-latency frame-0 rendering.

---

## Strict HyperFrames Determinism

- **Forbidden:** `requestAnimationFrame`, `Date.now()`, `performance.now()`, `THREE.Clock`, `setTimeout`/`setInterval` as animation clocks, unseeded `Math.random()`, infinite tweens (`repeat: -1`), and external texture URLs/CORS assets.
- Drive all Three.js camera moves, lighting, rotations, shaders, HUD counters, and captions strictly from HyperFrames' deterministic seek/timeline clock (`hf-seek` / `window.__hfThreeTime`) via `template/src/clock.js`.
- Seed all procedural Three.js textures, starfields, and particle layouts with `shared/prng.js` (`createSeededRandom`).
- Generate procedural offscreen Canvas textures offline before frame 0 (`template/src/textures.js`).

---

## Standard Pipeline Order

1. **Write Script:** Save the provided `SCRIPT` verbatim to `videos/<slug>/script.txt` (do **not** alter wording).
2. **Generate TTS Audio:**
   ```bash
   .venv/bin/python scripts/generate_tts.py \
     --script "videos/<slug>/script.txt" \
     --out "videos/<slug>/assets/voiceover.wav"
   ```
   Uses local **Kokoro-82M** (`kokoro-onnx`, auto-detecting full/fp16/int8 `.onnx` in `models/kokoro/`) with automatic fallback to `edge-tts` (`en-US-AndrewMultilingualNeural` / `en-US-ChristopherNeural`), trims dead edge silence preserving natural pauses, and normalizes to `-14 LUFS`, `48 kHz` stereo.
3. **Transcribe & Align:**
   ```bash
   .venv/bin/python scripts/transcribe_align.py \
     --audio "videos/<slug>/assets/voiceover.wav" \
     --script "videos/<slug>/script.txt" \
     --terms "<SPELLING_LOCK_TERMS>" \
     --out-json "videos/<slug>/assets/transcript.json" \
     --out-srt "videos/<slug>/output/<slug>_subtitles.srt"
   ```
   Runs `faster-whisper` (`small.en`, CPU `int8`, `word_timestamps=True`; pass `--model tiny.en` or `medium.en` if needed) aligned against `script.txt` and `--terms` so technical terms, numbers, ratios, and units have zero spelling errors with exact Whisper timestamps.
4. **Scaffold Composition:**
   ```bash
   mkdir -p "videos/<slug>/assets" "videos/<slug>/shared" "videos/<slug>/output"
   cp -a template/. "videos/<slug>/"
   cp -a shared/. "videos/<slug>/shared/"
   ```
   - Set `data-duration` in `videos/<slug>/index.html` to the exact `voiceover.wav` duration (optional `+0.25s` tail pad).
   - Wire `<audio id="voiceover" class="clip" src="assets/voiceover.wav" data-start="0" data-volume="1" data-track-index="2"></audio>`.
   - Inject `videos/<slug>/assets/transcript.json` into `<script id="transcript-data" type="application/json">`.
   - Build bespoke topic-appropriate Three.js procedural visuals and HUD metrics matching `SCRIPT` / `HUD_DATA` verbatim.
5. **Apply Deterministic Rules:** Confirm zero forbidden clocks/randomness/external URLs; ensure `data-show-safe-zones="false"` before rendering.
6. **Verification Gate Before Render:**
   ```bash
   npx hyperframes lint "videos/<slug>"
   npx hyperframes check "videos/<slug>" --json
   npx hyperframes snapshot "videos/<slug>" --frames 9
   ```
   *(You may also pass `--at <t1,t2,...>` to inspect specific major beats. Fix every error from `check --json` and confirm `samples > 0`.)*
   Inspect **all generated snapshot PNGs** under `videos/<slug>/.hyperframes/artifacts/snapshots/` to verify:
   - Three.js/WebGL rendered cleanly (no blank or black canvas, motion visible across frames)
   - HUD numbers and labels match `SCRIPT` / `HUD_DATA` verbatim
   - Captions are readable inside `y = 1280px–1440px`
   - Nothing clips unsafe margins (`top 150px`, `bottom 420px`, `right 140px`, `left 60px`)
   Fix any defects and re-snapshot before rendering.
7. **Render, Finalize & Report:**
   Iterate with `--quality draft` while tuning timing/visuals, then render the final master:
   ```bash
   npx hyperframes render "videos/<slug>" --quality draft -o "videos/<slug>/output/<slug>_draft.mp4"   # optional iteration pass
   npx hyperframes render "videos/<slug>" --quality high -o "videos/<slug>/output/<slug>_raw.mp4"      # or --quality delivery
   bash scripts/finalize_mp4.sh "videos/<slug>/output/<slug>_raw.mp4" "videos/<slug>/output/<slug>_final.mp4"
   rm -f "videos/<slug>/output/<slug>_raw.mp4" "videos/<slug>/output/<slug>_draft.mp4"
   ```
   Always report final `ffprobe` specs (exact duration, `1080x1920`, `30 fps`, codecs, sample rate), `+faststart` status (`moov` before `mdat`), measured loudness (`LUFS` / peak), and exact paths to `videos/<slug>/output/<slug>_final.mp4` and `videos/<slug>/output/<slug>_subtitles.srt`.

---

## Automatic Cloud Environment Boot

`.agents/environment.json` runs `bash scripts/bootstrap_env.sh` automatically on every new Remote Agents session (installing/verifying Node >= 22.19, `ffmpeg`/`ffprobe`, global `hyperframes` + headless browser, `.agents/skills/`, Python `.venv`, Kokoro v1.0 models with disk-space fp16/int8 fallback and graceful `edge-tts` fallback, and root `three` npm dependency synced to `template/assets/vendor/`).
