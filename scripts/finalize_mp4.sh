#!/usr/bin/env bash
set -euo pipefail

# Finalize a rendered MP4 for YouTube Shorts / Instagram Reels upload:
#   Usage: bash scripts/finalize_mp4.sh <input.mp4> <output.mp4>
# Guarantees 1080x1920, 30 fps, H.264 (libx264, yuv420p), AAC 48 kHz stereo, +faststart.

if [ "$#" -ne 2 ]; then
  printf 'Usage: %s <input.mp4> <output.mp4>\n' "$0" >&2
  exit 1
fi

INPUT="$1"
OUTPUT="$2"

if [ ! -f "$INPUT" ]; then
  printf '[finalize_mp4] ERROR: Input file not found: %s\n' "$INPUT" >&2
  exit 1
fi

command -v ffmpeg >/dev/null 2>&1 || { printf '[finalize_mp4] ERROR: ffmpeg missing\n' >&2; exit 1; }
command -v ffprobe >/dev/null 2>&1 || { printf '[finalize_mp4] ERROR: ffprobe missing\n' >&2; exit 1; }

mkdir -p "$(dirname "$OUTPUT")"

# Inspect input streams with ffprobe.
V_CODEC="$(ffprobe -v error -select_streams v:0 -show_entries stream=codec_name -of csv=p=0 "$INPUT" | head -n1)"
V_PIX="$(ffprobe -v error -select_streams v:0 -show_entries stream=pix_fmt -of csv=p=0 "$INPUT" | head -n1)"
V_W="$(ffprobe -v error -select_streams v:0 -show_entries stream=width -of csv=p=0 "$INPUT" | head -n1)"
V_H="$(ffprobe -v error -select_streams v:0 -show_entries stream=height -of csv=p=0 "$INPUT" | head -n1)"
V_FPS="$(ffprobe -v error -select_streams v:0 -show_entries stream=r_frame_rate -of csv=p=0 "$INPUT" | head -n1)"

A_CODEC="$(ffprobe -v error -select_streams a:0 -show_entries stream=codec_name -of csv=p=0 "$INPUT" | head -n1 || true)"
A_RATE="$(ffprobe -v error -select_streams a:0 -show_entries stream=sample_rate -of csv=p=0 "$INPUT" | head -n1 || true)"
A_CH="$(ffprobe -v error -select_streams a:0 -show_entries stream=channels -of csv=p=0 "$INPUT" | head -n1 || true)"

printf '[finalize_mp4] Input: video=%s/%s %sx%s @ %s | audio=%s/%sHz/%sch\n' \
  "$V_CODEC" "$V_PIX" "$V_W" "$V_H" "$V_FPS" "${A_CODEC:-none}" "${A_RATE:-0}" "${A_CH:-0}"

TMP_OUT="${OUTPUT}.tmp.$$.mp4"
trap 'rm -f "$TMP_OUT"' EXIT

VIDEO_OK=0
if [ "$V_CODEC" = "h264" ] && [ "$V_PIX" = "yuv420p" ] && [ "$V_W" = "1080" ] && [ "$V_H" = "1920" ] && [ "$V_FPS" = "30/1" ]; then
  VIDEO_OK=1
fi

AUDIO_OK=0
if [ "$A_CODEC" = "aac" ] && [ "$A_RATE" = "48000" ] && [ "$A_CH" = "2" ]; then
  AUDIO_OK=1
fi

if [ "$VIDEO_OK" -eq 1 ] && { [ "$AUDIO_OK" -eq 1 ] || [ -z "$A_CODEC" ]; }; then
  printf '[finalize_mp4] Streams match target spec; remuxing with +faststart (stream copy)...\n'
  ffmpeg -y -hide_banner -loglevel error -i "$INPUT" -c copy -movflags +faststart "$TMP_OUT"
else
  printf '[finalize_mp4] Normalizing streams to 1080x1920 30fps libx264 yuv420p + AAC 48kHz +faststart...\n'
  V_ARGS=(-c:v libx264 -pix_fmt yuv420p -r 30 -crf 18 -preset medium -vf "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1")
  if [ -n "$A_CODEC" ]; then
    A_ARGS=(-c:a aac -ar 48000 -ac 2 -b:a 192k)
  else
    A_ARGS=(-an)
  fi
  ffmpeg -y -hide_banner -loglevel error -i "$INPUT" "${V_ARGS[@]}" "${A_ARGS[@]}" -movflags +faststart "$TMP_OUT"
fi

mv -f "$TMP_OUT" "$OUTPUT"
trap - EXIT

printf '[finalize_mp4] Output ffprobe:\n'
ffprobe -v error \
  -show_entries format=duration,size \
  -show_entries stream=codec_name,pix_fmt,width,height,r_frame_rate,sample_rate,channels \
  -of json "$OUTPUT"

ATOM_ORDER="$(ffmpeg -v trace -i "$OUTPUT" -f null - 2>&1 | grep -m2 -E "type:'moov'|type:'mdat'" | tr '\n' ' ' || true)"
printf '[finalize_mp4] MP4 atom order: %s\n' "$ATOM_ORDER"
if printf '%s' "$ATOM_ORDER" | grep -q "moov.*mdat"; then
  printf '[finalize_mp4] +faststart VERIFIED (moov before mdat)\n'
else
  printf '[finalize_mp4] WARNING: moov atom was not detected before mdat\n' >&2
fi

if [ -n "$A_CODEC" ]; then
  printf '[finalize_mp4] Integrated loudness:\n'
  ffmpeg -i "$OUTPUT" -af ebur128=peak=true -f null - 2>&1 | tail -n 10
fi
