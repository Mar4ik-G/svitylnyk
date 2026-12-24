#!/bin/bash
# Швидкодія на копії даних: tests/perf.sh [папка userData]. Оригінал не змінюється.
cd "$(dirname "$0")/.."
unset NODE_OPTIONS ELECTRON_RUN_AS_NODE
UD=$(mktemp -d); [ -n "$1" ] && cp -R "$1"/. "$UD"/
SV_TEST=1 SV_USERDATA="$UD" SV_TEST_FILE="$PWD/tests/perf.js" ./node_modules/.bin/electron -r ./tests/perf-hook.js . 2>&1 | grep -E "PERF|TEST FAIL|Error|CONSOLE"
rm -rf "$UD"
