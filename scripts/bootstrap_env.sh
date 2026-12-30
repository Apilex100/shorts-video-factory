#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VENV_DIR="${REPO_ROOT}/.venv"
MODELS_DIR="${REPO_ROOT}/models/kokoro"
SKILLS_DIR="${REPO_ROOT}/.agents/skills"

KOKORO_MODEL_URL="https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx"
KOKORO_VOICES_URL="https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin"
KOKORO_MODEL_MIN_BYTES=300000000
KOKORO_VOICES_MIN_BYTES=20000000

DRY_RUN=0
if [ "${1:-}" = "--dry-run" ]; then
  DRY_RUN=1
fi

log() {
  printf '[bootstrap_env] %s\n' "$*"
}

warn() {
  printf '[bootstrap_env] WARNING: %s\n' "$*" >&2
}

die() {
  printf '[bootstrap_env] ERROR: %s\n' "$*" >&2
  exit 1
}

ensure_node() {
  if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
    die "Node.js >= 22.19 and npm are required on PATH."
  fi

  local node_ver
  node_ver="$(node -p 'process.versions.node')"
  if ! node -e '
    const [maj, min] = process.versions.node.split(".").map(Number);
    process.exit(maj > 22 || (maj === 22 && min >= 19) ? 0 : 1);
  '; then
    die "Node.js >= 22.19 is required (found v${node_ver})."
  fi
  log "Node.js v${node_ver}, npm v$(npm -v) OK"
}

ensure_ffmpeg() {
  if command -v ffmpeg >/dev/null 2>&1 && command -v ffprobe >/dev/null 2>&1; then
    log "ffmpeg & ffprobe OK ($(ffmpeg -version | head -n1))"
    return 0
  fi

  if [ "$DRY_RUN" -eq 1 ]; then
    warn "[dry-run] Would install ffmpeg/ffprobe via apt-get"
    return 0
  fi

  log "Installing ffmpeg..."
  if command -v apt-get >/dev/null 2>&1; then
    if [ "$(id -u)" -eq 0 ]; then
      DEBIAN_FRONTEND=noninteractive apt-get update -qq
      DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ffmpeg
    elif command -v sudo >/dev/null 2>&1; then
      sudo DEBIAN_FRONTEND=noninteractive apt-get update -qq
      sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ffmpeg
    else
      die "ffmpeg is missing and sudo is unavailable."
    fi
  else
    die "ffmpeg is missing and apt-get is unavailable. Install ffmpeg manually."
  fi

  command -v ffmpeg >/dev/null 2>&1 && command -v ffprobe >/dev/null 2>&1 \
    || die "ffmpeg/ffprobe still missing after installation."
  log "Installed $(ffmpeg -version | head -n1)"
}

ensure_hyperframes_and_skills() {
  if command -v hyperframes >/dev/null 2>&1; then
    log "hyperframes CLI OK ($(hyperframes --version 2>/dev/null || echo 'installed'))"
  elif [ "$DRY_RUN" -eq 1 ]; then
    warn "[dry-run] Would install global hyperframes CLI"
    return 0
  else
    log "Installing global hyperframes CLI..."
    npm install -g hyperframes
    hash -r
    command -v hyperframes >/dev/null 2>&1 || die "hyperframes CLI not found on PATH after install."
    log "Installed hyperframes CLI ($(hyperframes --version 2>/dev/null || echo 'installed'))"
  fi

  if [ "$DRY_RUN" -eq 1 ]; then
    log "[dry-run] Would verify HyperFrames browser and .agents/skills/"
  else
    log "Ensuring HyperFrames headless browser..."
    npx hyperframes browser ensure
  fi

  # Keep committed .agents/skills/ intact; only fetch/sync when missing.
  if [ -f "${SKILLS_DIR}/hyperframes/SKILL.md" ] && [ -f "${SKILLS_DIR}/hyperframes-cli/SKILL.md" ]; then
    log "HyperFrames skills already present in .agents/skills/"
    return 0
  fi

  if [ "$DRY_RUN" -eq 1 ]; then
    warn "[dry-run] Would sync HyperFrames skills into .agents/skills/"
    return 0
  fi

  log "Syncing HyperFrames skills into .agents/skills/..."
  mkdir -p "$SKILLS_DIR"
  if npx hyperframes skills update; then
    if [ -d "${HOME}/.agents/skills" ]; then
      for d in "${HOME}/.agents/skills"/*; do
        [ -d "$d" ] || continue
        local name
        name="$(basename "$d")"
        rm -rf "${SKILLS_DIR:?}/${name}"
        cp -a "$d" "${SKILLS_DIR}/${name}"
      done
      log "Synced HyperFrames skills into .agents/skills/"
    fi
  else
    warn "Could not fetch HyperFrames skills (network may be unavailable); continuing."
  fi
}

find_python() {
  local candidate
  for candidate in python3.12 python3.11 python3.10 python3; do
    if command -v "$candidate" >/dev/null 2>&1; then
      if "$candidate" -c 'import sys; raise SystemExit(0 if (3, 10) <= sys.version_info[:2] <= (3, 12) else 1)' 2>/dev/null; then
        command -v "$candidate"
        return 0
      fi
    fi
  done

  if command -v python3 >/dev/null 2>&1; then
    if python3 -c 'import sys; raise SystemExit(0 if sys.version_info >= (3, 10) else 1)' 2>/dev/null; then
      warn "Preferred Python 3.10–3.12 not found; falling back to $(python3 --version 2>&1)"
      command -v python3
      return 0
    fi
  fi

  die "Python 3.10–3.12 (or newer >= 3.10) is required."
}

ensure_python_venv() {
  local py_bin
  py_bin="$(find_python)"
  log "Using Python: $("$py_bin" --version) (${py_bin})"

  if [ ! -x "${VENV_DIR}/bin/python" ]; then
    if [ "$DRY_RUN" -eq 1 ]; then
      warn "[dry-run] Would create virtual environment at ${VENV_DIR}"
      return 0
    fi
    log "Creating virtual environment at ${VENV_DIR}..."
    "$py_bin" -m venv "$VENV_DIR"
  fi

  local venv_py="${VENV_DIR}/bin/python"
  if "$venv_py" -c "import kokoro_onnx, soundfile, edge_tts, faster_whisper" >/dev/null 2>&1; then
    log "Python packages OK in .venv (kokoro-onnx, soundfile, edge-tts, faster-whisper)"
    return 0
  fi

  if [ "$DRY_RUN" -eq 1 ]; then
    warn "[dry-run] Would install kokoro-onnx soundfile edge-tts faster-whisper into .venv"
    return 0
  fi

  log "Installing Python packages into .venv..."
  "$venv_py" -m pip install --upgrade --quiet pip
  "$venv_py" -m pip install --quiet kokoro-onnx soundfile edge-tts faster-whisper
  "$venv_py" -c "import kokoro_onnx, soundfile, edge_tts, faster_whisper; print('Python imports OK')"
}

download_kokoro_file() {
  local url="$1"
  local dest="$2"
  local min_bytes="$3"
  local name
  name="$(basename "$dest")"

  if [ -f "$dest" ]; then
    local size
    size="$(wc -c < "$dest" | tr -d ' ')"
    if [ "$size" -ge "$min_bytes" ]; then
      log "${name} already cached (${size} bytes)"
      return 0
    fi
    warn "${name} appears incomplete (${size} bytes); re-downloading..."
  fi

  if [ "$DRY_RUN" -eq 1 ]; then
    warn "[dry-run] Would download ${name} to ${dest}"
    return 0
  fi

  log "Downloading ${name}..."
  local tmp="${dest}.part"
  rm -f "$tmp"
  if ! curl -fSL --retry 2 --retry-delay 2 --connect-timeout 15 -o "$tmp" "$url"; then
    rm -f "$tmp"
    warn "Download blocked/failed for ${name}; scripts/generate_tts.py will fall back to edge-tts."
    return 1
  fi

  local got
  got="$(wc -c < "$tmp" | tr -d ' ')"
  if [ "$got" -lt "$min_bytes" ]; then
    rm -f "$tmp"
    warn "Downloaded ${name} is unexpectedly small (${got} bytes); falling back to edge-tts."
    return 1
  fi

  mv -f "$tmp" "$dest"
  log "Downloaded ${name} (${got} bytes)"
}

KOKORO_MODEL_FP16_URL="https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.fp16.onnx"
KOKORO_MODEL_INT8_URL="https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.int8.onnx"
KOKORO_FP16_MIN_BYTES=140000000
KOKORO_INT8_MIN_BYTES=70000000
KOKORO_FULL_DISK_KB=$((3 * 1024 * 1024))

get_free_disk_kb() {
  local target="$1"
  df -Pk "$target" | awk 'NR==2 {print $4}'
}

has_valid_kokoro_model() {
  local dir="$1"
  local f size min_bytes
  for f in "kokoro-v1.0.onnx:${KOKORO_MODEL_MIN_BYTES}" \
           "kokoro-v1.0.fp16.onnx:${KOKORO_FP16_MIN_BYTES}" \
           "kokoro-v1.0.int8.onnx:${KOKORO_INT8_MIN_BYTES}"; do
    local name="${f%%:*}"
    min_bytes="${f##*:}"
    if [ -f "${dir}/${name}" ]; then
      size="$(wc -c < "${dir}/${name}" | tr -d ' ')"
      if [ "$size" -ge "$min_bytes" ]; then
        log "${name} already cached (${size} bytes)"
        return 0
      fi
    fi
  done
  return 1
}

ensure_kokoro_models() {
  mkdir -p "$MODELS_DIR"

  if ! has_valid_kokoro_model "$MODELS_DIR"; then
    local free_kb
    free_kb="$(get_free_disk_kb "$MODELS_DIR")"
    if [ -n "$free_kb" ] && [ "$free_kb" -ge "$KOKORO_FULL_DISK_KB" ]; then
      log "Free disk >= 3 GB (${free_kb} KB); selecting kokoro-v1.0.onnx"
      download_kokoro_file "$KOKORO_MODEL_URL" "${MODELS_DIR}/kokoro-v1.0.onnx" "$KOKORO_MODEL_MIN_BYTES" \
        || download_kokoro_file "$KOKORO_MODEL_FP16_URL" "${MODELS_DIR}/kokoro-v1.0.fp16.onnx" "$KOKORO_FP16_MIN_BYTES" \
        || download_kokoro_file "$KOKORO_MODEL_INT8_URL" "${MODELS_DIR}/kokoro-v1.0.int8.onnx" "$KOKORO_INT8_MIN_BYTES" \
        || true
    else
      log "Free disk < 3 GB (${free_kb:-unknown} KB); trying quantized Kokoro model (fp16 -> int8)"
      download_kokoro_file "$KOKORO_MODEL_FP16_URL" "${MODELS_DIR}/kokoro-v1.0.fp16.onnx" "$KOKORO_FP16_MIN_BYTES" \
        || download_kokoro_file "$KOKORO_MODEL_INT8_URL" "${MODELS_DIR}/kokoro-v1.0.int8.onnx" "$KOKORO_INT8_MIN_BYTES" \
        || true
    fi
  fi

  download_kokoro_file "$KOKORO_VOICES_URL" "${MODELS_DIR}/voices-v1.0.bin" "$KOKORO_VOICES_MIN_BYTES" || true
}

ensure_root_npm_deps() {
  if [ ! -f "${REPO_ROOT}/package.json" ]; then
    warn "Root package.json not found; skipping npm install."
    return 0
  fi

  if [ -d "${REPO_ROOT}/node_modules/three/build" ]; then
    log "Root npm dependency (three) OK"
  elif [ "$DRY_RUN" -eq 1 ]; then
    warn "[dry-run] Would run npm install at repo root for three"
    return 0
  else
    log "Installing root npm dependencies (three)..."
    if [ -f "${REPO_ROOT}/package-lock.json" ]; then
      npm --prefix "$REPO_ROOT" ci --silent --no-audit --no-fund
    else
      npm --prefix "$REPO_ROOT" install --silent --no-audit --no-fund
    fi
  fi

  # Sync ESM vendor bundle into template/assets/vendor/ for offline HyperFrames serving.
  local vendor_dir="${REPO_ROOT}/template/assets/vendor"
  if [ -d "${REPO_ROOT}/template" ] && [ -d "${REPO_ROOT}/node_modules/three/build" ]; then
    if [ "$DRY_RUN" -eq 1 ]; then
      log "[dry-run] Would ensure template/assets/vendor/ Three.js ESM files"
      return 0
    fi
    mkdir -p "$vendor_dir"
    if [ ! -f "${vendor_dir}/three.module.js" ] || [ ! -f "${vendor_dir}/three.core.js" ] \
      || ! cmp -s "${REPO_ROOT}/node_modules/three/build/three.module.js" "${vendor_dir}/three.module.js"; then
      cp "${REPO_ROOT}/node_modules/three/build/three.module.js" "${vendor_dir}/three.module.js"
      cp "${REPO_ROOT}/node_modules/three/build/three.core.js" "${vendor_dir}/three.core.js"
      log "Synced Three.js ESM bundle to template/assets/vendor/"
    else
      log "template/assets/vendor/ Three.js bundle OK"
    fi
  fi
}

main() {
  log "Bootstrapping Shorts Video Factory in ${REPO_ROOT} (dry-run=${DRY_RUN})"
  ensure_node
  ensure_ffmpeg
  ensure_hyperframes_and_skills
  ensure_python_venv
  ensure_kokoro_models
  ensure_root_npm_deps
  log "Bootstrap complete."
}

main "$@"
