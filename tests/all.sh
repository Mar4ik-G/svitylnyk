#!/bin/bash
# Усі перевірки програми: tests/all.sh [назва …]. Кожна працює на власній порожній папці даних.
# SV_LIMIT — скільки секунд чекати на одну перевірку (240); SV_JOBS — скільки запускати одночасно (типово 3); SV_FIXTURES — готові файли-зразки; SV_LOGS — куди класти журнали.
cd "$(dirname "$0")/.."
unset NODE_OPTIONS ELECTRON_RUN_AS_NODE
export SV_LOGS="${SV_LOGS:-$(mktemp -d)}"; mkdir -p "$SV_LOGS"
if [ -z "$SV_FIXTURES" ]; then export SV_FIXTURES="$SV_LOGS/fixtures"; node tests/fixtures.js "$SV_FIXTURES" || exit 1; fi

UNIT="bibletext-unit bibleimport-unit presorder-unit quotes-unit speechref-unit"
APP="monkey stress music remote-modes photo media remote-pres presbible biblefind pres remote presorder remote-sync style pins vbm dbl autotitle versegap songbooks preachers bgflat"   # найдовші — першими
[ $# -gt 0 ] && { UNIT=""; APP="$*"; }

one() {
  t=$1; log="$SV_LOGS/$t.log"; ud=$(mktemp -d); s=$SECONDS
  case $t in
    *-unit) node "tests/$t.js" > "$log" 2>&1; rc=$? ;;
    *)
      flags="--no-sandbox --force-color-profile=srgb"; [ "$(uname)" = Linux ] && flags="$flags --disable-gpu"
      SV_TEST=1 SV_PHASE=1 SV_USERDATA="$ud" SV_TEST_FILE="$PWD/tests/$t.js" ./node_modules/.bin/electron . $flags > "$log" 2>&1 & pid=$!
      ( sleep "${SV_LIMIT:-240}"; kill $pid 2>/dev/null ) >/dev/null 2>&1 & guard=$!
      wait $pid; rc=$?; kill $guard 2>/dev/null; wait $guard 2>/dev/null
      if [ "$t" = stress ]; then   # зміна за мить до виходу; потім пошкоджений файл
        grep -q "Остання перед виходом" "$ud/svitylnyk-data.json" && echo "✅ Зміни за мить до виходу збережено" >> "$log" || echo "❌ Останню зміну втрачено" >> "$log"
        head -c 300 "$ud/svitylnyk-data.json" > "$ud/x" && mv "$ud/x" "$ud/svitylnyk-data.json"
        SV_TEST=1 SV_PHASE=2 SV_USERDATA="$ud" SV_TEST_FILE="$PWD/tests/$t.js" ./node_modules/.bin/electron . $flags >> "$log" 2>&1 || rc=1
      fi
      grep -qE "❌|TEST FAIL" "$log" && rc=1
      grep -qE "✅|→ live" "$log" || rc=1 ;;
  esac
  rm -rf "$ud"
  [ $rc = 0 ] && echo "✅ $t ($((SECONDS - s)) с)" || { echo "❌ $t ($((SECONDS - s)) с) — $log"; grep -E "❌|✗|TEST FAIL|НЕ ПРОЙДЕНО" "$log" | head -12 | cut -c1-260; return 1; }
}
export -f one
printf '%s\n' $APP $UNIT | xargs -P "${SV_JOBS:-3}" -I{} bash -c 'one {}'
rc=$?
[ $rc = 0 ] && echo "УСЕ ПРОЙДЕНО" || { echo "Є ПОМИЛКИ, журнали: $SV_LOGS"; exit 1; }
