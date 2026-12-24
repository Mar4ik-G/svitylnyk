// Перевірка вбудованих перекладів: тексти цілі, без розірваних слів, чужих літер і старого правопису.
// node tests/bibletext-unit.js
'use strict';
const fs = require('fs'), path = require('path');
const load = f => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'bibles', f), 'utf8'));
let bad = 0;
const check = (name, list) => {
  if (list.length) { bad++; console.log(`✗ ${name}: ${list.length}\n   ` + list.slice(0, 8).join('\n   ')); }
  else console.log(`✓ ${name}`);
};
const GAP = 'вірш відсутній';
function* verses(b) { for (const bk of b.books) for (const [c, ch] of bk.chapters.entries()) for (const [v, t] of ch.entries()) yield [`${bk.name} ${c + 1}:${v + 1}`, t]; }
const find = (b, re) => [...verses(b)].filter(([, t]) => re.test(t) && !t.includes(GAP)).map(([r, t]) => `${r}: ${t.slice(0, 90)}`);

const oh = load('uk_ohienko.json'), ku = load('uk_kulish.json');
const size = b => { let n = 0; for (const _ of verses(b)) n++; return n; };
check('Огієнко: 66 книг, 31168 віршів', oh.books.length === 66 && size(oh) === 31168 ? [] : [`${oh.books.length} книг, ${size(oh)} віршів`]);
check('Куліш: 66 книг, 31102 вірші', ku.books.length === 66 && size(ku) === 31102 ? [] : [`${ku.books.length} книг, ${size(ku)} віршів`]);
check('Куліш: бракує лише трьох віршів, яких нема у виданні', (() => {
  const gaps = [...verses(ku)].filter(([, t]) => t.includes(GAP)).map(([r]) => r);
  return gaps.length === 3 ? [] : gaps;
})());
for (const [name, b] of [['Огієнко', oh], ['Куліш', ku]]) {
  check(`${name}: порожні вірші`, [...verses(b)].filter(([, t]) => !t.trim()).map(([r]) => r));
  check(`${name}: російські літери, латиниця, цифри`, find(b, /[ъёэыЪЁЭЫa-zA-Z0-9]/));
  check(`${name}: пробіл перед знаком, подвійні пробіли`, find(b, / [,.;:!?]|  |^\s|\s$/));
  check(`${name}: велика літера посеред слова`, find(b, /[а-яіїєґ][А-ЯІЇЄҐ]/));
  check(`${name}: розірвані слова`, find(b, /(^|\s)(труп а|проти в проти|Та к|Я к|[гґлмнпрстфхцчшщдГҐКЛМНПРСТФХЦЧШЩД])(\s|$)|дириґет|жервт|зомною|длячого/));
}
check('Огієнко: зайва крапка після ! або ?', find(oh, /[!?]\.(?!\.)/));
check('Biblica: латинські літери', find(load('uk_npu.json'), /[a-zA-Z]/));
check('Синодальний: залишки розмітки', find(load('ru_synodal.json'), /[<>a-zA-Z]/));
// тире, загублені в інтернет-копії Огієнка
const dash = (b, bi, c, v) => b.books[bi].chapters[c - 1][v - 1];
check('Огієнко: тире на місці', [[0, 27, 22, 'Голос — голос Яковів'], [42, 14, 6, 'Я — дорога'], [44, 13, 7, 'кому честь — честь']].filter(([bi, c, v, s]) => !dash(oh, bi, c, v).includes(s)).map(x => x.join(' ')));
check('Куліш: сучасний правопис (ї після приголосної, сьв, зьв)', find(ku, /[бвгґджзйклмнпрстфхцчшщ]ї|[сз]ь[вп]/i));
check('Куліш: «ся» і «меш/муть» разом із дієсловом', find(ku, /[а-яіїєґ]+(ть|в|ти) ся[ ,.;:!?]|[а-яіїєґ]+ти (меш|муть|мете|ме|му)[ ,.;:!?]/));
check('Куліш: відновлені вірші', [[9, 18, 33, 'Абессаломе'], [3, 16, 37, 'Елеазарові'], [10, 4, 25, 'виноградиною']].filter(([bi, c, v, s]) => !dash(ku, bi, c, v).includes(s)).map(x => x.join(' ')));
console.log(bad ? `\nНЕ ПРОЙДЕНО: ${bad}` : '\nУСЕ ГАРАЗД');
process.exit(bad ? 1 : 0);
