#!/bin/bash
# Чи не сповільнює показ фонове фото: tests/perf-bg.sh [фото.jpg]. SV_SOFT=1 — без відеокарти, як на слабкому ноутбуці.
cd "$(dirname "$0")/.."
unset NODE_OPTIONS ELECTRON_RUN_AS_NODE
UD=$(mktemp -d); export SV_PHOTO="${1:-$UD/photo.jpg}"
[ -f "$SV_PHOTO" ] || ffmpeg -hide_banner -loglevel error -y -f lavfi -i "mandelbrot=size=3840x2160:rate=1" -frames:v 1 -q:v 2 "$SV_PHOTO"
flags=""; [ -n "$SV_SOFT" ] && flags="--disable-gpu"
SV_TEST=1 SV_USERDATA="$UD/data" SV_TEST_FILE="$PWD/tests/perf-bg.js" ./node_modules/.bin/electron . $flags 2>&1 | grep -E "PERF|TEST FAIL|CONSOLE"
rm -rf "$UD"
