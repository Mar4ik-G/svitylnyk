// Профілі проповідників: вибір перемикає переклад, пошук починається з нього; додавання кількох перекладів; об'єднані вірші.
const fs = require('fs'), path = require('path'), os = require('os');
const snap = require('./shot.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = async ({ control, output, quitSafely }) => {
  const js = c => control().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const results = [], check = (name, ok, info = '') => { results.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${name}${info !== '' ? ' — ' + info : ''}`); };
  const bibles = require('../app/bibles');
  // переклад-зразок у форматі bolls.life: Мт 5, вірш 4 об'єднано з третім
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sv-bib-')), file = path.join(dir, 'UMT.json');
  const rows = extra => JSON.stringify(Array.from({ length: 30 }, (_, i) => ({ translation: 'UMT', book: 40, chapter: 5, verse: i + 1, text: i === 2 ? 'Блаженні вбогі, їм належить небо; блаженні засмучені, вони втішаться' + extra : 'слова вірша номер ' + (i + 1) })).filter(r => r.verse !== 4));
  fs.writeFileSync(file, rows(''));
  await js(`closeHelp(); setTab('bible');`);
  const a = bibles.add(file); await js(`await addedBibles(${JSON.stringify([a])})`);
  check('Переклад додано й вибрано', (await js(`return $('bibleSel').value`)) === a.id && a.name === 'Свята Біблія: Сучасною мовою' && !a.replaced, a.name);
  fs.writeFileSync(file, rows(' оновлено')); const b = bibles.add(file); await js(`await addedBibles(${JSON.stringify([b])})`);
  check('Той самий файл удруге — оновлення, а не копія', b.replaced && b.id === a.id && (await js(`return bibleList.filter(x => x.id.startsWith('user:')).length`)) === 1);
  check('Оновлений текст видно одразу', (await js(`return (await getBible('${a.id}')).books[39].chapters[4][2]`)).endsWith('оновлено'));
  check('Пошук теж бачить оновлений текст', (await js(`return (await runBibleSearch('засмучені втішаться оновлено', null)).results[0]`)).text.endsWith('оновлено'));
  // об'єднаний вірш
  await js(`await goToRef('Мт 5:4')`);
  check('Вірш 4 об’єднано з 3 — у перегляді третій', (await js(`return [sel, selEnd].join()`)) === '2,2');
  await js(`goLive(3, 3)`); await sleep(300);
  check('На екран теж іде третій', (await output().webContents.executeJavaScript(`document.querySelector('#out').innerText`)).includes('засмучені'));

  // профілі
  const oh = await js(`return bibleList.find(b => b.id.includes('ohienko')).id`), sy = await js(`return bibleList.find(b => b.id.includes('synodal')).id`);
  await js(`await setBible('${oh}'); $('preacherSel').value = '__add'; await $('preacherSel').onchange({ target: $('preacherSel') });`);
  check('«Додати проповідника…» відкриває вікно', await js(`return !$('preachModal').classList.contains('hidden')`));
  await js(`$('btnPreachAdd').click()`); check('Без імені не додає', await js(`return data.preachers.length === 0 && $('preachName').classList.contains('invalid')`));
  await js(`$('preachName').value = 'Іван'; $('preachBible').value = '${sy}'; await addPreacher();`);
  check('Щойно доданого вибрано, переклад — його', (await js(`return [$('preacherSel').selectedOptions[0].text, $('bibleSel').value].join(' | ')`)).endsWith(sy), await js(`return $('preacherSel').selectedOptions[0].text`));
  await js(`openPreachers(); $('preachName').value = 'Петро'; $('preachBible').value = '${oh}'; await addPreacher(); openPreachers();`);
  await sleep(200); await snap(control(), 'pr-1-list');
  await js(`closePreachers(); await goToRef('Пс 23:1');`);
  await js(`await choosePreacher(data.preachers.find(p => p.name === 'Іван').id)`);
  check('Зміна проповідника: відкритий псалом — той самий, з номером цього перекладу', await js(`return current.ch === 22 && current.bibleId === '${sy}' && /Пастырь/.test(slides[0].text)`), await js(`return currentTitle`));
  await js(`$('preacherSel').focus(); $('preacherSel').value = data.preachers.find(p => p.name === 'Іван').id; await $('preacherSel').onchange({ target: $('preacherSel') });`);
  check('Після вибору стрілки гортають слайди, а не список', await js(`return document.activeElement.tagName !== 'SELECT' && handleKey({ key: 'ArrowRight', code: 'ArrowRight' })`));
  // поки вантажиться переклад, оператор відкрив інше — його не перебиваємо
  await js(`const p = setBible('${oh}'); await loadItem({ type: 'bible', bibleId: '${oh}', book: 42, ch: 3 }, { sel: 15 }); await p; delete bibleCache['${sy}']; const p2 = setBible('${sy}'); await loadItem({ type: 'bible', bibleId: '${oh}', book: 44, ch: 8 }, { sel: 27 }); await p2;`);
  check('Зміна перекладу не перебиває щойно відкрите місце', await js(`return current.book === 44 && current.ch === 8 && sel === 27 && data.settings.bibleId === '${sy}'`));
  // пошук починається з його перекладу
  const via = async q => js(`return (await runBibleSearch(${JSON.stringify(q)}, null)).results.map(x => x.via)`);
  for (const q of ['любовь', 'так возлюбил Бог мир']) { const v = await via(q), k = v.findIndex(Boolean); check(`Пошук «${q}»: спершу його переклад`, v[0] === '' && (k < 0 || !v.slice(k).includes('')), `${v.filter(x => !x).length} з ${v.length}`); }
  const ranks = await js(`let ok = 0, all = 0; for (const b of bibleList.filter(x => x.id.startsWith('builtin'))) { data.settings.bibleId = b.id; for (const q of ['любов', 'світло життя', 'хліб життя', 'страх Господній']) { const r = (await runBibleSearch(q, null)).results, i = r.findIndex(x => !x.via), k = r.findIndex((x, n) => n > i && x.via); all++; if (i < 0 || k < 0 || r.slice(k).every(x => x.via)) ok++; } } data.settings.bibleId = '${sy}'; return [ok, all]`);
  check('Після першого свого збігу чужі не вклинюються', ranks[0] === ranks[1], ranks.join(' з '));
  check('Чого немає в його перекладі — знаходить в інших', (await js(`return (await runBibleSearch('Я можу все в тому хто мене зміцнює', null)).results[0]`)).b === 49);
  await js(`$('bibleRef').value = 'пастир'; await smartBible('пастир', false); await choosePreacher(data.preachers.find(p => p.name === 'Петро').id)`);
  check('Відкритий пошук оновлюється під нового проповідника', await js(`return !$('bibleResultsBox').classList.contains('hidden') && $('bibleHint').textContent.includes('Огієнко')`), await js(`return $('bibleHint').textContent`));
  await sleep(200); await snap(control(), 'pr-2-search');
  // тимчасово інший переклад
  await js(`await setBible('${a.id}')`);
  check('Інший переклад вручну — підказка про профіль', await js(`return !$('preacherNote').classList.contains('hidden') && $('preacherNoteText').textContent.includes('Огієнко')`));
  await sleep(150); await snap(control(), 'pr-3-note');
  await js(`await $('btnPreacherBack').onclick()`); check('«Повернути»', (await js(`return data.settings.bibleId`)) === oh && await js(`return $('preacherNote').classList.contains('hidden')`));
  await js(`await setBible('${a.id}'); await $('btnPreacherKeep').onclick();`); check('«Запам’ятати цей» міняє профіль', (await js(`return data.preachers.find(p => p.name === 'Петро').bibleId`)) === a.id);
  await js(`await choosePreacher('')`); check('«Без профілю» не міняє перекладу', (await js(`return data.settings.preacherId + data.settings.bibleId`)) === a.id);
  check('Помилок у пульті немає', (await js('return window.__errCount || 0')) === 0);
  fs.rmSync(dir, { recursive: true });
  console.log(results.every(Boolean) ? 'PREACHERS PASS' : 'PREACHERS FAIL');
  await quitSafely();
};
