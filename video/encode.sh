#!/bin/bash
# Turns the numbered pictures into clips for the edit. Run from the video folder: bash encode.sh [clip names]
F=node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe
P=../data/video
mkdir -p public/shots
for d in wide tall studio tour-wide tour-tall; do
  [ -d $P/$d ] || continue
  for s in $(ls $P/$d | sed 's/-[0-9]*\.jpg//' | sort -u); do
    [ $# -gt 0 ] && [[ " $* " != *" $s "* ]] && continue
    "$F" -y -loglevel error -framerate 30 -i "$P/$d/$s-%04d.jpg" -c:v libx264 -crf 15 -preset medium -pix_fmt yuv420p -g 15 "public/shots/$d-$s.mp4" < /dev/null && echo "$d-$s $(ls $P/$d/$s-*.jpg | wc -l)"
  done
done
