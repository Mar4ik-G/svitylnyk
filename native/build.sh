#!/bin/bash
# Збирає помічника для звуку (macOS, Intel + Apple Silicon) у build/native/audiotap
set -e
cd "$(dirname "$0")/.."
mkdir -p build/native; T=$(mktemp -d)
for a in arm64 x86_64; do swiftc -O -target $a-apple-macos13.0 native/audiotap.swift -o "$T/$a"; done
lipo -create "$T/arm64" "$T/x86_64" -output build/native/audiotap
codesign -s - -f build/native/audiotap
rm -r "$T"
