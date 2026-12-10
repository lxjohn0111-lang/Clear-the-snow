#!/usr/bin/env bash
# Builds the CrazyGames covers and preview videos from rendered covers and frames.
#   scripts/capture/encode.sh <coversDir> <landscapeFramesDir> <portraitFramesDir> <outDir>
# Videos: the static cover is the opening frame, then a short crossfade into real-speed gameplay.
# H.264, 30 fps, no audio, about 19 s (CrazyGames: 15-20 s, max 50 MB, 1920x1080 and 1080x1620).
set -euo pipefail
covers=$1 framesL=$2 framesP=$3 out=$4
mkdir -p "$out"

# covers: 1920x1080 as rendered; portrait 2:3 and square 1:1 scaled down to the required sizes
cp "$covers/cover_landscape.png" "$out/cover-landscape-1920x1080.png"
ffmpeg -loglevel error -y -i "$covers/cover_portrait.png" -vf scale=800:1200:flags=lanczos "$out/cover-portrait-800x1200.png"
ffmpeg -loglevel error -y -i "$covers/cover_square.png" -vf scale=800:800:flags=lanczos "$out/cover-square-800x800.png"

video() { # cover frames width height output
  local cover=$1 frames=$2 w=$3 h=$4 dst=$5
  ffmpeg -loglevel error -y \
    -loop 1 -framerate 30 -t 1.5 -i "$cover" \
    -framerate 30 -i "$frames/f_%04d.png" \
    -filter_complex "[0:v]scale=$w:$h:flags=lanczos,setsar=1,format=yuv420p[c];[1:v]scale=$w:$h:flags=lanczos,setsar=1,format=yuv420p[g];[c][g]xfade=transition=fade:duration=0.5:offset=1.0[v]" \
    -map "[v]" -an -r 30 -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -profile:v high -movflags +faststart "$dst"
}
video "$covers/cover_landscape.png" "$framesL" 1920 1080 "$out/video-landscape-1920x1080.mp4"
video "$covers/cover_portrait.png" "$framesP" 1080 1620 "$out/video-portrait-1080x1620.mp4"

for f in "$out"/video-*.mp4; do
  ffprobe -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate,codec_name:format=duration,size -of compact=p=0 "$f" | tr '\n' ' '
  echo " <- $(basename "$f")"
done
