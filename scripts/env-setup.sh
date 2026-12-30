#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VENV_DIR="${REPO_ROOT}/.venv"
MODELS_DIR="${REPO_ROOT}/models/kokoro"

KOKORO_MODEL_URL="https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx"
KOKORO_VOICES_URL="https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin"
KOKORO_MODEL_MIN_BYTES=300000000
KOKORO_VOICES_MIN_BYTES=20000000

log() {
  printf '[env-setup] %s\n' "$*"
}

die() {
  printf '[env-setup] ERROR: %s\n' "$*" >&2
  exit 1
}

check_node() {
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
    log "ffmpeg and ffprobe OK ($(ffmpeg -version | head -n1))"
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
      die "ffmpeg missing and sudo unavailable."
    fi
  else
    die "ffmpeg missing and apt-get unavailable. Install ffmpeg manually."
  fi

  command -v ffmpeg >/dev/null 2>&1 && command -v ffprobe >/dev/null 2>&1 \
    || die "ffmpeg/ffprobe still missing after installation."
  log "Installed $(ffmpeg -version | head -n1)"
}

ensure_hyperframes() {
  if command -v hyperframes >/dev/null 2>&1; then
    log "hyperframes CLI OK ($(hyperframes --version 2>/dev/null || echo 'installed'))"
  else
    log "Installing global hyperframes CLI..."
    npm install -g hyperframes
    hash -r
    command -v hyperframes >/dev/null 2>&1 || die "hyperframes CLI not found on PATH after install."
    log "Installed hyperframes CLI ($(hyperframes --version 2>/dev/null || echo 'installed'))"
  fi

  log "Ensuring HyperFrames headless browser..."
  npx hyperframes browser ensure
}

find_python312() {
  local py=""
  if command -v python3.12 >/dev/null 2>&1; then
    py="$(command -v python3.12)"
  elif command -v python3 >/dev/null 2>&1; then
    py="$(command -v python3)"
  else
    die "Python 3.12+ is required."
  fi

  if ! "$py" -c 'import sys; raise SystemExit(0 if sys.version_info >= (3, 12) else 1)'; then
    die "Python >= 3.12 is required (found $("$py" --version 2>&1))."
  fi
  printf '%s\n' "$py"
}

ensure_python_venv() {
  local py_bin
  py_bin="$(find_python312)"
  log "Using Python: $("$py_bin" --version) (${py_bin})"

  if [ ! -x "${VENV_DIR}/bin/python" ]; then
    log "Creating virtual environment at ${VENV_DIR}..."
    "$py_bin" -m venv "$VENV_DIR"
  fi

  local venv_py="${VENV_DIR}/bin/python"
  if "$venv_py" -c "import kokoro_onnx, soundfile, edge_tts, faster_whisper" >/dev/null 2>&1; then
    log "Python packages already installed in .venv"
  else
    log "Installing Python packages into .venv..."
    "$venv_py" -m pip install --upgrade --quiet pip
    "$venv_py" -m pip install --quiet kokoro-onnx soundfile edge-tts faster-whisper
  fi

  "$venv_py" -c "import kokoro_onnx, soundfile, edge_tts, faster_whisper; print('Python imports OK')"
}

download_if_missing() {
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
    log "${name} appears incomplete (${size} bytes); re-downloading..."
  fi

  log "Downloading ${name}..."
  local tmp="${dest}.part"
  rm -f "$tmp"
  curl -fSL --retry 3 --retry-delay 2 --connect-timeout 20 -o "$tmp" "$url"

  local got
  got="$(wc -c < "$tmp" | tr -d ' ')"
  if [ "$got" -lt "$min_bytes" ]; then
    rm -f "$tmp"
    die "Downloaded ${name} is unexpectedly small (${got} bytes)."
  fi

  mv -f "$tmp" "$dest"
  log "Downloaded ${name} (${got} bytes)"
}

ensure_kokoro_models() {
  mkdir -p "$MODELS_DIR"
  download_if_missing "$KOKORO_MODEL_URL" "${MODELS_DIR}/kokoro-v1.0.onnx" "$KOKORO_MODEL_MIN_BYTES"
  download_if_missing "$KOKORO_VOICES_URL" "${MODELS_DIR}/voices-v1.0.bin" "$KOKORO_VOICES_MIN_BYTES"
}

ensure_template_deps() {
  local tpl_dir="${REPO_ROOT}/template"
  if [ ! -f "${tpl_dir}/package.json" ]; then
    return 0
  fi

  if [ ! -d "${tpl_dir}/node_modules/three/build" ]; then
    log "Installing template Node dependencies (three)..."
    if [ -f "${tpl_dir}/package-lock.json" ]; then
      npm --prefix "$tpl_dir" ci --silent --no-audit --no-fund
    else
      npm --prefix "$tpl_dir" install --silent --no-audit --no-fund
    fi
  else
    log "Template dependencies (three) OK"
  fi

  local vendor_dir="${tpl_dir}/assets/vendor"
  mkdir -p "$vendor_dir"
  if [ ! -f "${vendor_dir}/three.module.js" ] || [ ! -f "${vendor_dir}/three.core.js" ] \
    || ! cmp -s "${tpl_dir}/node_modules/three/build/three.module.js" "${vendor_dir}/three.module.js"; then
    cp "${tpl_dir}/node_modules/three/build/three.module.js" "${vendor_dir}/three.module.js"
    cp "${tpl_dir}/node_modules/three/build/three.core.js" "${vendor_dir}/three.core.js"
    log "Synced Three.js ESM vendor bundle to template/assets/vendor/"
  else
    log "template/assets/vendor/ Three.js bundle OK"
  fi
}

main() {
  log "Setting up shorts-video-factory in ${REPO_ROOT}"
  check_node
  ensure_ffmpeg
  ensure_hyperframes
  ensure_python_venv
  ensure_kokoro_models
  ensure_template_deps
  log "Setup complete."
}

main "$@"
