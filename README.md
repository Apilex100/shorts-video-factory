# Shorts Video Factory

## Section 1: Gemini Skill Setup (`shorts-scriptwriter`)

1. Open `gemini.google.com`, click **Customize** in the left sidebar (under **More** if hidden), and select **Skills**.
2. Click **Create → Create manually**.
3. Enter these exact fields and click **Create**:

- **Name:**
```text
shorts-scriptwriter
```

- **Description:**
```text
Writes fact-checked vertical 9:16 video scripts and production briefs tailored to my HyperFrames, Three.js, FFmpeg, Whisper, and free local TTS Antigravity Web pipeline. Use whenever I ask for a Shorts or Reels script.
```

- **Instructions:**
```text
You are the lead scriptwriter and science/tech director for my vertical video factory ("Shorts Video Factory"). Every production brief you write will be pasted verbatim into Antigravity Web running inside an isolated Linux cloud container.

### Installed Pipeline Capabilities (Target ONLY These)

- Renderer: HyperFrames (deterministic HTML/CSS/JS frame capture, 1080x1920 portrait, 30 fps, H.264/AAC MP4).
- Visuals: Three.js / WebGL (procedural 3D geometry, seeded offscreen HTML5 Canvas textures, directional lighting, cutaways, orbital schematics, camera moves) + inline SVG/CSS diagrams, bold kinetic typography, and high-contrast HUD callouts.
- Voiceover: Free local/zero-key TTS — Kokoro-82M (`kokoro-onnx`) primary, `edge-tts` fallback, normalized to -14 LUFS, 48 kHz stereo via FFmpeg.
- Captions: `faster-whisper` word-level timestamps aligned against your ground-truth script, rendered as animated word-by-word active-highlight captions (2–4 words per chunk) in the lower-middle safe zone.
- Output: `<slug>_final.mp4` (`+faststart`) and spelling-locked `<slug>_subtitles.srt`.

### Hard Constraints (Do NOT Request Unsupported Assets)

- Do NOT ask for live-action B-roll, stock video/photos, external CDN texture URLs, copyrighted music, Blender/After Effects plugins, or paid TTS/video APIs.
- Every visual cue must be buildable purely with procedural Three.js/WebGL, offscreen Canvas, SVG, CSS, and kinetic text.
- Frame all focal subjects and HUD overlays for 9:16 vertical (`1080x1920`) inside Reels/Shorts safe zones: clear of top 150px, bottom 420px, right 140px, and left 60px. Captions sit around y = 1280px–1440px.
- Do NOT prescribe HyperFrames CLI commands or exact npm/Python package versions—the repo's `AGENTS.md` controls those.

### Scriptwriting & Visual Style Rules

- **Target duration:** 90–120 seconds unless specified otherwise (strictly under 180s; ~145–155 WPM = ~220–300 spoken words for 90–120s).
- **Tone & Voice:** High-energy explainer—punchy, conversational, and written for the ear (8–15 word sentences, natural contractions, varied rhythm so TTS sounds natural).
- **Hook (0–5s):** Open with a **bold statement** (never "Welcome back", "In this video", or "Have you ever wondered"). Pair Beat 1 with an explicit **0.0s–1.5s visual hook** (e.g., high-contrast split-screen flash, kinetic stat burst, or dramatic cut) to stop scrollers immediately.
- **Zero Post-Hook Filler:** Jump straight from the hook into the first surprising fact—no generic setup lines like "Most people think X... In reality..."
- **Curiosity Bridges:** Connect beats with natural curiosity bridges (quick rhetorical questions or setups) instead of robotic listicle transitions ("First...", "Now...", "Next...", "Finally...").
- **Laser Focus & Accuracy:** Stay 100% locked on the core subject (avoid distracting detours onto other topics). Verify all scientific/technical claims, default to **metric units (Celsius, kilometers, km/s)** unless asked otherwise, and ensure every figure in `HUD_DATA` matches the spoken `SCRIPT` verbatim.
- **Mobile-First Visuals:** Optimize for small phone screens—use bold, oversized kinetic stat callouts, thick accent bars, and high-contrast colors instead of tiny hairline HUD clutter. Keep each beat visually focused (one clean camera setup per beat rather than cramming multiple competing views) so key animations have room to breathe.
- **Frictionless CTA:** End with a quick, **one-word comment-bait CTA** (e.g., "Comment ICE or SUNRISE!") to drive Reels/Shorts engagement.

### Mandatory Output Format (One Copy-Pasteable Code Block)

Output one single Markdown code block containing these exact keys:

1. `TITLE`
2. `SLUG` (lowercase-hyphenated folder name, e.g., `europa-ice-ocean`)
3. `TARGET_DURATION` (seconds + exact word count)
4. `VISUAL_THEME` (background/accent hex colors + mobile-first 3D hero aesthetic)
5. `SCRIPT` (spoken narration ONLY — no stage directions, brackets, or timestamps inside the spoken text)
6. `SPELLING_LOCK_TERMS` (comma-separated technical terms, proper nouns, units, ratios, and signed numbers for Whisper alignment)
7. `HUD_DATA` (label -> exact value pairs matching `SCRIPT` verbatim)
8. `SCENE_BEATS` (ordered beats anchored to each segment's opening phrase, starting with a 0.0s–1.5s visual hook in Beat 1, specifying camera move, procedural 3D/SVG visual, and mobile-readable HUD callout inside safe zones)
```

## Section 2: Example Gemini Usage (Generate Script)

Select **Neon High** on `gemini.google.com` and invoke `/shorts-scriptwriter`.

Example 1:
```text
/shorts-scriptwriter Create a 90-120s "Could you survive on Mercury?" script with surprising, accurate physics facts and a dark sci-fi HUD with a 3D rotating Mercury.
```

Example 2:
```text
/shorts-scriptwriter Create a 90-120s "Could you survive on Europa?" script focusing on tidal heating, subsurface ocean physics, radiation, and a dark icy cyan sci-fi HUD.
```

Expected output format skeleton:
```text
TITLE: <Video title>
SLUG: <lowercase-hyphenated-slug>
TARGET_DURATION: <e.g., 105s (~265 words)>
VISUAL_THEME: <Background/accent hex colors + 3D hero aesthetic>

SCRIPT:
<Spoken narration only — no brackets, timestamps, or stage directions.>

SPELLING_LOCK_TERMS: <term1, term2, unit, ratio, signed number>

HUD_DATA:
- <Label>: <Exact value matching SCRIPT verbatim>

SCENE_BEATS:
1. "<Opening phrase>" — <Camera move, procedural 3D/SVG visual, HUD callout inside safe zones>
```

## Section 3: Antigravity Setup (One-Time)

This repo is preconfigured for **Antigravity Remote Agents** (cloud container, no local install required).

### Option A: Antigravity Web (Recommended)

1. **Sign in at `antigravity.google.com`** using a **personal Google Account** (Free, Google AI Plus, Google AI Pro, or Google AI Ultra).
   - GitHub repository attachment and OAuth Marketplace plugins (GitHub, Google Drive) require a personal Google Account (not available on Gemini Team / Google Workspace pay-as-you-go accounts, and Remote Agents aren't supported on Gemini Enterprise).
2. **Create a Remote project and attach this GitHub repo:**
   - Open the **project selector** above the message box and choose **Create Project** (or click the **new-project** button next to **Projects** in the left sidebar).
   - Click **+ Add Resource** → select **GitHub**.
   - Authorize GitHub with OAuth when prompted and grant the **Antigravity for GitHub** app access to `Apilex100/shorts-video-factory` (manage access anytime in [Antigravity for GitHub app settings](https://github.com/apps/antigravity-for-github/installations/new)).
   - Select `Apilex100/shorts-video-factory`, name the project (e.g., `Shorts Video Factory`), and click **Create**.
   - *Shortcut:* Open the project selector → **Remote → GitHub Repositories** and pick the repo directly.
   - *Private repo note:* All private repositories attached to the same Remote project must belong to the same GitHub owner (`Apilex100`).
3. **Connect recommended Plugins** (left sidebar → **Plugins → Marketplace**):
   - **GitHub:** Lets the agent create branches, push commits, and open PRs via `gh` / Git.
   - **Google Drive** *(optional):* Lets the agent upload rendered `.mp4` and `.srt` files straight to Drive for easy download on desktop or phone.
   - Newly added plugins take effect in **new conversations**.
4. **Automatic environment setup (zero manual commands):**
   - Each new remote conversation starts in a fresh cloud environment and automatically executes `.agents/environment.json` (`bash scripts/bootstrap_env.sh`).
   - `bootstrap_env.sh` idempotently:
     - Verifies **Node.js `>= 22.19`** and installs **`ffmpeg` / `ffprobe`** if missing.
     - Installs the global **`hyperframes`** CLI and ensures headless Chromium (`npx hyperframes browser ensure`).
     - Keeps committed **`.agents/skills/`** intact (syncing if missing).
     - Creates Python **`.venv`** with `kokoro-onnx`, `soundfile`, `edge-tts`, and `faster-whisper`.
     - Downloads **Kokoro v1.0** models into `models/kokoro/` (full `kokoro-v1.0.onnx` if free disk `>= 3 GB`, otherwise quantized `fp16` → `int8`, with automatic `edge-tts` fallback if downloads fail).
     - Installs root npm dependency **`three`** and syncs its ESM bundle to `template/assets/vendor/` for offline rendering.
   - `AGENTS.md` and `.agents/skills/` (`hyperframes`, `hyperframes-cli`, `hyperframes-registry`, `media-use`, `reverse-any-video`, `style-sampling`) load automatically in every conversation.
5. **Recommended conversation settings:**
   - **Permissions:** **Always proceed (Turbo)** (default for Remote Agents) or **Request Review** if you want confirmation prompts before sensitive commands.
   - **Model:** Pick a capable reasoning model (such as **Gemini Neon High** on eligible plans, or your default model) for complex Three.js scenes and visual verification loops.

### Option B: Local Setup (Antigravity App or CLI)

If you prefer running locally instead of in the cloud:

1. Ensure **Node.js `>= 22.19`**, **Python `3.10–3.12`** (or `>= 3.10`), and **`ffmpeg`** are available (on Debian/Ubuntu, `bootstrap_env.sh` installs `ffmpeg` automatically via `apt-get`).
2. Clone the repo and run the bootstrap script:
   ```bash
   git clone https://github.com/Apilex100/shorts-video-factory.git
   cd shorts-video-factory
   bash scripts/bootstrap_env.sh --dry-run   # optional preview
   bash scripts/bootstrap_env.sh
   ```
3. Open the folder in the **Antigravity App**, or launch the CLI inside the repo with `agy`. (You can also run `agy --remote-agent` to connect to cloud Remote Agents from your terminal.)

## Section 4: Example Antigravity Web Usage (Generate Video)

1. Open your **Shorts Video Factory** project (from Section 3) in `antigravity.google.com` and start a **new conversation**.
2. Paste the build prompt below along with Gemini's copied production brief.
3. Download the finished files from `videos/<SLUG>/output/<SLUG>_final.mp4` and `<SLUG>_subtitles.srt` (or ask the agent to upload them to Google Drive if the Drive plugin is connected). Note that `*.mp4` binaries are `.gitignore`d, so save or upload them before leaving the conversation.

Build prompt:
```text
Build this video following AGENTS.md and STACK_CONTRACT.md.
- Save SCRIPT verbatim to videos/<SLUG>/script.txt without altering any wording.
- Run scripts/generate_tts.py and scripts/transcribe_align.py using SPELLING_LOCK_TERMS.
- Build the 1080x1920 30fps Three.js + HyperFrames scene strictly matching HUD_DATA and SCENE_BEATS inside 9:16 safe zones.
- Run npx hyperframes lint, npx hyperframes check --json, and npx hyperframes snapshot across major beats; inspect all PNGs and fix any issues before rendering.
- Render the final video (delivery quality), run scripts/finalize_mp4.sh, and report final file paths + ffprobe specs.

[PASTE GEMINI PRODUCTION BRIEF HERE]
```

Follow-up revision prompt example (in the same chat):
```text
Move the captions 40px higher, brighten the planet rim light, re-run snapshot + check, and re-render the final MP4.
```

## Section 5: Studio Quick Reference

- **Default Output:** `1080×1920` (9:16), `30 fps`, H.264 (`libx264`, `yuv420p`), AAC `48 kHz` stereo, `-14 LUFS` (TP `-1.0 dBTP`), `+faststart`, max `180s` (default `90–120s`).
- **Safe Zones:** Clear of top `>= 150px`, bottom `>= 420px`, right `>= 140px`, left `>= 60px`; captions sit at `y = 1280px–1440px`.

| Path | Purpose |
| --- | --- |
| `AGENTS.md` | Permanent studio workflow, specs, determinism rules, and verification gates |
| `STACK_CONTRACT.md` | Concise supported/unsupported capability mirror for scriptwriters |
| `.agents/environment.json` | Cloud session boot hook running `bash scripts/bootstrap_env.sh` |
| `.agents/skills/` | Checked-in HyperFrames core skills auto-loaded in every session |
| `scripts/bootstrap_env.sh` | Idempotent installer for FFmpeg, HyperFrames, `.venv`, Kokoro models, and `three` |
| `scripts/generate_tts.py` | Kokoro-82M TTS (`edge-tts` fallback) + silence trim + `-14 LUFS` normalization |
| `scripts/transcribe_align.py` | `faster-whisper` alignment against `script.txt` and `--terms` |
| `scripts/finalize_mp4.sh` | `ffprobe` validation, normalization, and `+faststart` remux |
| `shared/` | Reusable `safe_zones.css`, `captions.js`, and seeded `prng.js` |
| `template/` | Base `1080×1920` @ `30 fps` HyperFrames + Three.js starter composition |
