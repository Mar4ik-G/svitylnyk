// Імпорт перекладів Біблії з різних форматів (src/bibleimport.js). Запуск: node tests/bibleimport-unit.js
'use strict';
const BI = require('../src/bibleimport.js');
const res = [];
const check = (name, ok) => { res.push(!!ok); console.log((ok ? '✅ ' : '❌ ') + name); };
const v = (b, bk, c, n) => b.books[bk].chapters[c - 1] && b.books[bk].chapters[c - 1][n - 1];
// щоб пройти поріг «щонайменше 20 віршів»
const filler = f => Array.from({ length: 25 }, (_, i) => f(i + 1)).join('\n');

// 1. Zefania
const zef = `<?xml version="1.0" encoding="utf-8"?>
<XMLBIBLE biblename="Тест"><INFORMATION><title>Тестовий переклад</title><rights>CC BY-SA 4.0</rights></INFORMATION>
<BIBLEBOOK bnumber="43" bname="Від Івана"><CHAPTER cnumber="3">
<VERS vnumber="16">Бо так Бог &amp; полюбив<NOTE type="x-studynote">примітка</NOTE> світ</VERS>
${filler(i => `<VERS vnumber="${i + 16}">вірш ${i + 16}</VERS>`)}
</CHAPTER></BIBLEBOOK>
<BIBLEBOOK bnumber="70" bname="Товит"><CHAPTER cnumber="1"><VERS vnumber="1">апокриф</VERS></CHAPTER></BIBLEBOOK>
</XMLBIBLE>`;
const z = BI.parse('test.xml', zef);
check('Zefania: назва з INFORMATION', z.name === 'Тестовий переклад');
check('Zefania: ліцензія', z.license === 'CC BY-SA 4.0');
check('Zefania: Ів 3:16 без примітки, з декодованими символами', v(z, 42, 3, 16) === 'Бо так Бог & полюбив світ');
check('Zefania: 66 книг, апокрифи пропущено', z.books.length === 66 && z.books[42].name === 'Від Івана');

// 2. USFX (eBible.org)
const usfx = `<?xml version="1.0"?><usfx><book id="JHN"><h>Івана</h><c id="1"/><p><v id="1"/>На початку було Слово<f caller="+">виноска</f>,<ve/> <v id="2"/>Воно в Бога було.<ve/></p>
${filler(i => `<v id="${i + 2}"/>вірш ${i + 2}<ve/>`)}</book>
<book id="TOB"><c id="1"/><v id="1"/>апокриф<ve/></book></usfx>`;
const u = BI.parse('ukrtest_usfx.xml', usfx);
check('USFX: Ів 1:1 без виноски', v(u, 42, 1, 1) === 'На початку було Слово,');
check('USFX: Ів 1:2', v(u, 42, 1, 2) === 'Воно в Бога було.');
check('USFX: назва з імені файлу', u.name === 'ukrtest usfx');

// 3. OSIS
const osis = `<osis><osisText><header><work><title>OSIS тест</title><rights>Public Domain</rights></work></header>
<div type="book" osisID="Ps"><chapter osisID="Ps.23"><verse osisID="Ps.23.1">Господь — то мій Пастир<note>н</note></verse>
${filler(i => `<verse osisID="Ps.23.${i + 1}">вірш ${i + 1}</verse>`).replace('osisID="Ps.23.1"', 'osisID="Ps.23.99"')}</chapter></div></osisText></osis>`;
const o = BI.parse('a.osis.xml', osis);
check('OSIS: Пс 23:1', v(o, 18, 23, 1) === 'Господь — то мій Пастир');
check('OSIS: назва й ліцензія', o.name === 'OSIS тест' && o.license === 'Public Domain');

// 4. VPL (вірш на рядок)
const vpl = 'GEN 1:1 На початку створив Бог небо та землю.\n' + filler(i => `MAT 5:${i} блаженні ${i}`);
const l = BI.parse('ukrtest_vpl.txt', vpl);
check('VPL: Бут 1:1', v(l, 0, 1, 1) === 'На початку створив Бог небо та землю.');
check('VPL: Мт 5:3', v(l, 39, 5, 3) === 'блаженні 3');

// 4б. bolls.life (плаский JSON)
const row = (book, chapter, verse, text) => ({ pk: 1, translation: 'CUV23', book, chapter, verse, text, comment: 'примітка' });
const bo = BI.parse('CUV23.json', JSON.stringify([
  row(43, 3, 16, '<sup>ⓐ</sup>Бо так Бог <i>полюбив</i> світ<sup>[1]</sup>, що дав [Свого] Сина.</J>'),
  row(19, 23, 1, '<b>Псалом Давида.</b> ГОСПОДЬ — мій Пастир.<br>'),
  row(67, 1, 1, 'апокриф'),
  ...Array.from({ length: 25 }, (_, i) => row(40, 5, i + 1, 'вірш ' + (i + 1)))
]));
check('bolls.life: Ів 3:16 без виносок і тегів', v(bo, 42, 3, 16) === 'Бо так Бог полюбив світ, що дав [Свого] Сина.');
check('bolls.life: Пс 23:1', v(bo, 18, 23, 1) === 'Псалом Давида. ГОСПОДЬ — мій Пастир.');
check('bolls.life: назва, ліцензія, 66 книг', /Сучасний/.test(bo.name) && /©/.test(bo.license) && bo.books.length === 66);
const many = (t, extra = {}) => Array.from({ length: 25 }, (_, i) => ({ translation: t, book: 40, chapter: 5, verse: i + 1, text: 'вірш ' + (i + 1), ...extra }));
const um = BI.parse('UMT.json', JSON.stringify(many('UMT').filter(r => r.verse !== 4)));
check('UMT: назва й позначка, що вірші об’єднано', um.name === 'Свята Біблія: Сучасною мовою' && um.merged && !v(um, 39, 5, 4));
const ge = BI.parse('SYNOD-Gece.json', JSON.stringify([{ translation: 'SYNOD', book: 1, chapter: 2, verse: 4, text: '`Господь` Бог создал' }, ...many('SYNOD', { gece_headings: [] })]));
check('Синодальний (Гёце): своя назва, без розмітки «`»', /Гёце/.test(ge.name) && !ge.merged && v(ge, 0, 2, 4) === 'Господь Бог создал');

// 5. Нумерація псалмів
const lxxBooks = BI.UK_NAMES.map(n => ({ name: n, chapters: [] }));
lxxBooks[18].chapters = Array.from({ length: 151 }, (_, i) => Array.from({ length: i === 8 ? 39 : 10 }, (_, k) => 'в' + k));
lxxBooks[0].chapters = [Array.from({ length: 31 }, () => 'в')];
check('Псалми як у Синодальному розпізнано', BI.parse('s.json', JSON.stringify({ name: 'Синод', books: lxxBooks })).numbering === 'lxx');
lxxBooks[18].chapters[8] = lxxBooks[18].chapters[8].slice(0, 20);
check('Звичайні псалми не позначено', !BI.parse('s.json', JSON.stringify({ name: 'X', books: lxxBooks })).numbering);

// 6. Помилки
let err = '';
try { BI.parse('x.txt', 'просто текст без віршів'); } catch (e) { err = e.message; }
check('Файл без віршів відхилено', /віршів/.test(err));
err = '';
try { BI.parse('x.json', '{"foo":1}'); } catch (e) { err = e.message; }
check('Невірний JSON відхилено', /формат/.test(err));

// 7. Вбудовані переклади: Синодальний розпізнається як LXX, Огієнко — ні
const fs = require('fs'), path = require('path');
const bib = f => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'bibles', f), 'utf8'));
check('Вбудований Синодальний — нумерація LXX', BI.lxxPsalms(bib('ru_synodal.json')));
check('Вбудований Огієнко — звичайна нумерація', !BI.lxxPsalms(bib('uk_ohienko.json')));

console.log(res.every(Boolean) ? 'BIBLEIMPORT PASS' : 'BIBLEIMPORT FAIL');
process.exitCode = res.every(Boolean) ? 0 : 1;
