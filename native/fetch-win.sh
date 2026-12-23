#!/bin/bash
# Складає build/native/win для Windows-збірки: whisper-server, бібліотеки Visual C++ і швидка модель. Усе звіряється за сумою або підписом джерела.
set -e
trap 'echo "::error::fetch-win.sh: рядок $LINENO: $BASH_COMMAND"' ERR
cd "$(dirname "$0")/.."
O=build/native/win; mkdir -p "$O"; T=$(mktemp -d)
PY=python3; "$PY" -c "" 2>/dev/null || PY=python
# помічник для звуку: усі канали входу через WASAPI. Компілятор — mingw, а якщо його немає, zig із PyPI
if [ native/audiotap-win.c -nt "$O/audiotap.exe" ] || [ native/pick.h -nt "$O/audiotap.exe" ]; then
  if command -v x86_64-w64-mingw32-gcc >/dev/null; then CC="x86_64-w64-mingw32-gcc -static"
  else "$PY" -m venv "$T/v"; V="$T/v/bin/python"; [ -x "$V" ] || V="$T/v/Scripts/python"; "$V" -m pip -q install ziglang==0.15.1; CC="$V -m ziglang cc -target x86_64-windows-gnu"; fi
  $CC -O2 -s -Wall -o "$O/audiotap.exe" native/audiotap-win.c -lole32 -lshell32 -luuid
fi
[ -f "$O/.ready-b5907" ] && { rm -r "$T"; exit 0; }
sum() { [ "$( (shasum -a 256 "$1" 2>/dev/null || sha256sum "$1") | cut -d' ' -f1)" = "$2" ] || { echo "Контрольна сума не збігається: $1"; exit 1; }; }
curl -fLsS -o "$T/w.zip" https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip
sum "$T/w.zip" ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b
"$PY" -I -m zipfile -e "$T/w.zip" "$T/w"   # unzip є не скрізь
cp "$T/w/Release/"{whisper-server.exe,whisper.dll,ggml.dll,ggml-base.dll} "$T/w/Release/"ggml-cpu-*.dll "$O/"
curl -fLsS -o "$O/ggml-small-q5_1.bin" https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin
sum "$O/ggml-small-q5_1.bin" ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb
# бібліотеки VC++ з офіційного пакета Microsoft (на чистому Windows їх може не бути)
curl -fLsS -o "$T/vc.exe" https://aka.ms/vs/17/release/vc_redist.x64.exe
"$PY" -I native/vcredist.py "$T/vc.exe" "$O"
touch "$O/.ready-b5907"; rm -r "$T"; ls -l "$O"
