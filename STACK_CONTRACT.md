# Shorts Video Factory — Stack Contract

Concise capability mirror for scriptwriting and planning skills (e.g., Gemini `shorts-scriptwriter`). All scripts, visual directions, and `HUD_DATA` produced for this studio must stay within the supported capabilities below.

## Supported Renderer & Output Format
- **Engine:** HyperFrames CLI (`0.10.82`) with bundled headless Chromium (`chrome-headless-shell`), deterministic timeline/seek clock (`hf-seek` / `window.__hfThreeTime`).
- **Format:** `1080×1920` (9:16 vertical), `30 fps`, H.264 (`libx264`, `yuv420p`), AAC `48 kHz` stereo, `+faststart` (`moov` before `mdat`).
- **Duration:** Max `180s`; default **`90–120s`** unless specified otherwise.
- **Finalizer:** `scripts/finalize_mp4.sh` verifies streams with `ffprobe`, normalizes if needed, remuxes with `+faststart`, and prints integrated loudness.

## Supported Visual Capabilities
- **3D / WebGL:** Procedural **Three.js** (`0.188.0`, vendored offline in `template/assets/vendor/`) — custom geometries, cutaways, orbits, particles, starfields, lighting, and shaders driven strictly by the deterministic frame clock.
- **2D / HUD:** Offline **HTML5 Canvas** procedural textures generated before frame 0, inline **SVG** vector diagrams/callouts, and CSS-styled HUD cards/counters.
- **Color Palette (Dark Sci-Fi HUD):** Background `#05070B`, cyan data `#38BDF8`, solar amber highlights `#F59E0B`, primary text `#F8FAFC`, muted text `#94A3B8`.
- **Fonts:** HyperFrames-bundled `Inter` and `JetBrains Mono` (offline, zero network fetches).
- **Determinism:** All randomness seeded via `shared/prng.js` (`createSeededRandom`); zero `requestAnimationFrame`, `Date.now()`, `performance.now()`, `THREE.Clock`, timers, unseeded `Math.random()`, or infinite tweens (`repeat: -1`).

## Supported Audio & Alignment
- **TTS (Zero Paid APIs):**
  - Primary: local **`kokoro-onnx`** (`models/kokoro/`, auto-detecting `kokoro-v1.0.onnx` / `kokoro-v1.0.fp16.onnx` / `kokoro-v1.0.int8.onnx` + `voices-v1.0.bin`), authoritative narrator voices (default `am_michael`).
  - Automatic fallback: **`edge-tts`** (`en-US-AndrewMultilingualNeural`, then `en-US-ChristopherNeural`; override via `--edge-voice` or a `*Neural` `--voice`).
- **Loudness & Cleanup:** FFmpeg trims dead leading/trailing silence (keeping natural breath pauses) and runs two-pass `loudnorm` to **`-14 LUFS`** (`TP -1.0 dBTP`), `48 kHz` stereo.
- **Transcription & Alignment:** **`faster-whisper`** (`small.en` default, CPU `int8`, `word_timestamps=True`; switchable via `--model tiny.en|medium.en`) aligned against verbatim `script.txt` and `--terms` spelling-lock tokens to produce `transcript.json` and sidecar `.srt` subtitles with zero spelling drift.

## Mandatory 9:16 Safe Zones & Captions
- **Safe Margins (`shared/safe_zones.css`):**
  - Top `>= 150px` (`y < 150px`)
  - Bottom `>= 420px` (`y > 1500px`)
  - Right `>= 140px` (`x > 940px`)
  - Left `>= 60px` (`x < 60px`)
  - Active safe canvas: `x = 60–940` (`880px` wide), `y = 150–1500` (`1350px` tall).
- **Word-by-Word Captions (`shared/captions.js`):** `2–4` words per chunk, active word highlighted in `#F59E0B` with subtle pop scale inside a dark translucent pill, positioned at **`y = 1280px–1440px`**. Transcript is embedded in `<script id="transcript-data" type="application/json">` for zero-latency frame-0 rendering.

## Unsupported Assets & Hard Constraints
Do **not** request, fetch, or rely on:
- External video files or stock footage clips
- CDN / external texture, image, font, or media URLs (CORS/network fetches during render)
- Copyrighted music or unlicensed audio tracks
- Blender, After Effects, Cinema 4D, or third-party desktop video plugins
- Paid APIs (OpenAI TTS, ElevenLabs, HeyGen cloud, stock media APIs, etc.)
- Ad-hoc heavy npm packages outside `scripts/bootstrap_env.sh`

## Scriptwriter Handoff Contract
Provide:
- **Slug:** kebab-case folder name (`videos/<slug>/`)
- **`SCRIPT`:** exact narration-only plain text (saved verbatim to `script.txt`)
- **`SPELLING_LOCK_TERMS`:** comma-separated technical terms, acronyms, numbers, ratios, and units passed via `--terms`
- **`HUD_DATA`:** exact numeric metrics/labels matching `SCRIPT` verbatim
- **Visual Brief:** procedural Three.js/Canvas/SVG beats fitting inside the safe canvas above `y = 1280px`
