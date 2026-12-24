#!/bin/bash
# Чи встигає цей Mac розпізнавати проповідь для Світильника.
# Запуск: двічі клацнути файл, або в Терміналі: bash ~/Downloads/test-speech-mac.command
#   1) сам озвучує кілька фраз голосом Lesya і міряє, скільки секунд їх розпізнає кожна модель;
#   2) за бажанням — наживо з мікрофона: говорите, а текст з'являється на екрані.
# Результат зберігається на робочий стіл: svitylnyk-speech-test.txt — надішліть його.
# --auto — лише перша частина, без мікрофона.
set -u
cd "$(dirname "$0")" 2>/dev/null || true
OUT="$HOME/Desktop/svitylnyk-speech-test.txt"
exec > >(tee "$OUT") 2>&1
AUTO=0; [ "${1:-}" = "--auto" ] && AUTO=1
WORK=$(mktemp -d /tmp/svl-speech.XXXXXX)
SRV=""
cleanup() { [ -n "$SRV" ] && kill "$SRV" 2>/dev/null; rm -rf "$WORK"; }
trap cleanup EXIT

echo "=== Перевірка розпізнавання мови для Світильника — $(date '+%Y-%m-%d %H:%M') ==="
CPU=$(sysctl -n machdep.cpu.brand_string)
CORES=$(sysctl -n hw.physicalcpu)
RAM=$(( $(sysctl -n hw.memsize) / 1073741824 ))
echo "Комп'ютер: $(sysctl -n hw.model), $CPU, ядер: $CORES, пам'яті: ${RAM} ГБ, macOS $(sw_vers -productVersion)"
echo

# --- whisper.cpp ---
for d in /opt/homebrew/bin /usr/local/bin; do [ -x "$d/brew" ] && eval "$("$d/brew" shellenv)"; done
if ! command -v whisper-server >/dev/null; then
  if ! command -v brew >/dev/null; then
    echo "Потрібен Homebrew. Встановіть його командою з https://brew.sh, а потім запустіть цей файл ще раз."
    exit 1
  fi
  echo "Встановлюю whisper.cpp (програма розпізнавання, ~10 МБ)…"
  brew install whisper-cpp || { echo "Не вдалося встановити whisper-cpp"; exit 1; }
fi
echo "whisper.cpp: $(command -v whisper-server)"

# --- моделі (ті самі, що завантажує Світильник) ---
DIR="$HOME/Library/Application Support/Svitylnyk/speech"
mkdir -p "$DIR"
HF=https://huggingface.co/ggerganov/whisper.cpp/resolve/main
get_model() { # файл sha256 назва
  local f="$DIR/$1"
  if [ -f "$f" ] && [ "$(shasum -a 256 "$f" | cut -d' ' -f1)" = "$2" ]; then return 0; fi
  echo "Завантажую модель «$3» ($1)…"
  # смужка прогресу — лише на екран, не у файл з результатами
  { curl -L --fail -# -o "$f.part" "$HF/$1" 2>/dev/tty || curl -L --fail -s -o "$f.part" "$HF/$1"; } || { echo "Не вдалося завантажити $1"; return 1; }
  if [ "$(shasum -a 256 "$f.part" | cut -d' ' -f1)" != "$2" ]; then echo "Файл $1 пошкоджений"; rm -f "$f.part"; return 1; fi
  mv "$f.part" "$f"
}
TURBO="$DIR/ggml-large-v3-turbo-q5_0.bin"
SMALL="$DIR/ggml-small-q5_1.bin"
get_model ggml-large-v3-turbo-q5_0.bin 394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2 "точна, 574 МБ" || exit 1
get_model ggml-small-q5_1.bin ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb "швидка, 190 МБ" || exit 1
echo

# --- фрази голосом Lesya ---
PHRASES=(
  "Бо так полюбив Бог світ, що дав Сина Свого Однородженого, щоб кожен, хто вірує в Нього, не загинув, але мав життя вічне."
  "Господь то мій пастир, тому в недостатку не буду. На пасовиськах зелених оселить мене, на тихую воду мене поведе."
  "І от батько побачив сина ще здалека, змилосердився, побіг, кинувся йому на шию і поцілував його."
)
if ! say -v '?' | grep -q '^Lesya'; then
  echo "Немає українського голосу Lesya, тому автоматичну перевірку пропущено."
  echo "Додати його: Системні параметри → Доступність → Вміст мовлення → Системний голос → Керувати голосами → Українська → Lesya."
  NOVOICE=1
else
  NOVOICE=0
  for i in 0 1 2; do say -v Lesya -o "$WORK/$i.wav" --data-format=LEI16@16000 "${PHRASES[$i]}"; done
fi

PORT=18740
start_srv() { # опис, далі параметри whisper-server
  [ -n "$SRV" ] && kill "$SRV" 2>/dev/null && wait "$SRV" 2>/dev/null
  whisper-server "$@" -l uk --host 127.0.0.1 --port $PORT -sns > "$WORK/srv.log" 2>&1 &
  SRV=$!
  for _ in $(seq 1 240); do curl -s -m1 "http://127.0.0.1:$PORT/" >/dev/null && return 0; kill -0 $SRV 2>/dev/null || break; sleep 0.5; done
  echo "   whisper-server не запустився:"; tail -5 "$WORK/srv.log"; return 1
}
ask() { # файл → "секунди|текст"
  curl -s -o "$WORK/r.json" -w '%{time_total}' "http://127.0.0.1:$PORT/inference" -F file=@"$1" -F response_format=json -F temperature=0 -F language=uk
  printf '|'; perl -0ne 'print $1 if /"text"\s*:\s*"(.*?)\\n?"\s*}/s' "$WORK/r.json"
}
BEST=""; BESTR=999; LASTR=999
run_cfg() { # назва, далі параметри
  local name=$1; shift
  echo "--- $name"
  start_srv "$@" || return
  if grep -qiE 'using (Metal|MTL)|ggml_metal_init: found device' "$WORK/srv.log"; then echo "   відеокарта (Metal): так"; else echo "   відеокарта (Metal): ні, рахує процесор"; fi
  ask "$WORK/0.wav" >/dev/null   # розігрів
  local sum=0 dur=0
  for i in 0 1 2; do
    local d r t txt; d=$(afinfo "$WORK/$i.wav" | awk '/estimated duration/{print $3}')
    r=$(ask "$WORK/$i.wav"); t=${r%%|*}; txt=${r#*|}
    printf '   фраза %.1f с → розпізнав за %.1f с: %s\n' "$d" "$t" "$txt"
    sum=$(echo "$sum + $t" | bc -l); dur=$(echo "$dur + $d" | bc -l)
  done
  local ratio; ratio=$(echo "$sum / $dur" | bc -l)
  printf '   у середньому %.2f с роботи на 1 с мови — ' "$ratio"
  if (( $(echo "$ratio < 0.25" | bc -l) )); then echo "дуже швидко: можна підказувати, не чекаючи кінця фрази"
  elif (( $(echo "$ratio < 0.6" | bc -l) )); then echo "встигає з запасом"
  elif (( $(echo "$ratio < 1" | bc -l) )); then echo "ледве встигає: підказки запізнюватимуться"
  else echo "не встигає"; fi
  LASTR=$ratio
  if (( $(echo "$ratio < $BESTR" | bc -l) )); then BESTR=$ratio; BEST="$name"; fi
}

if [ "$NOVOICE" = 0 ]; then
  echo "=== 1. Автоматична перевірка (говорити не треба) ==="
  run_cfg "Точна модель, як у Світильнику на Mac" -m "$TURBO"
  run_cfg "Точна модель, швидкий режим" -m "$TURBO" -t "$CORES" -ac 512
  RT=$LASTR
  run_cfg "Швидка модель (як на Windows)" -m "$SMALL" -t "$CORES" -ac 512
  [ -n "$SRV" ] && kill "$SRV" 2>/dev/null; SRV=""
  echo
  echo "Найшвидше: $BEST ($(printf '%.2f' "$BESTR") с на 1 с мови)"
  echo
fi

[ "$AUTO" = 1 ] && exit 0
printf "=== 2. Наживо з мікрофона. Почати? [Enter — так, н — ні] "
read -r a </dev/tty
case "$a" in н*|Н*|n*|N*) exit 0;; esac
# точна модель, якщо встигає з запасом, інакше швидка
MODEL="$TURBO"; [ -n "$BEST" ] && (( $(echo "${RT:-999} >= 0.3" | bc -l) )) && MODEL="$SMALL"
echo "Модель: $(basename "$MODEL"). macOS може спитати дозвіл на мікрофон для Терміналу — дозвольте."
echo "Говоріть або увімкніть проповідь з динаміка. Текст оновлюється кожні 2 секунди."
echo "Якщо він запізнюється чи пропускає слова — комп'ютер не встигає. Завершити: Ctrl+C."
echo
whisper-stream -m "$MODEL" -l uk -t "$CORES" --step 2000 --length 8000 -ac 512 -f "$WORK/live.txt" 2>"$WORK/stream.log"
echo
echo "--- текст із мікрофона:"; cat "$WORK/live.txt" 2>/dev/null
grep -E 'total time|encode time' "$WORK/stream.log" | tail -2
