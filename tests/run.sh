#!/bin/bash
# Стрес-тести Світильника (Linux, потрібен xvfb-run)
cd "$(dirname "$0")/.."
unset NODE_OPTIONS
UD=$(mktemp -d)
run() { SV_TEST=1 SV_USERDATA="$UD" SV_TEST_FILE="$PWD/tests/stress.js" SV_PHASE=$1 \
  xvfb-run -a -s "-screen 0 1920x1080x24" ./node_modules/.bin/electron . --no-sandbox --disable-gpu 2>&1 | grep -E "✅|❌|PHASE|TEST FAIL|CONSOLE" ; }

echo "=== Фаза 1: робота, збої, швидкий вихід ==="
run 1
echo "--- перевірка: зміна перед миттєвим виходом збережена?"
if grep -q "Остання перед виходом" "$UD/svitylnyk-data.json"; then echo "✅ Зміни, зроблені за мить до виходу, збережено"; else echo "❌ Останню зміну втрачено"; fi
echo "--- імітую раптове вимкнення: обрізаю файл бібліотеки"
head -c 300 "$UD/svitylnyk-data.json" > "$UD/x" && mv "$UD/x" "$UD/svitylnyk-data.json"
echo "=== Фаза 2: запуск з пошкодженим файлом ==="
run 2
echo "--- резервні копії:"; ls "$UD/backups"
echo "--- журнал (останні рядки):"; tail -5 "$UD/logs/svitylnyk.log"
rm -rf "$UD"
