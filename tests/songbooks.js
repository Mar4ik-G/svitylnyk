// Збірники: імпорт у вибраний збірник, об'єднання, перейменування, поле «Збірник» у редакторі.
const fs = require('fs');
const snap = require('./shot.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = async ({ control, quitSafely }) => {
  const js = c => control().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const results = [], check = (name, ok, info = '') => { results.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${name}${info !== '' ? ' — ' + info : ''}`); };
  const b64 = f => fs.readFileSync(process.env.SV_FIXTURES + '/vbmtest/' + f).toString('base64');
  const parse = (f, as = f) => `await api.parseSongbook('${as}', Uint8Array.from(atob('${b64(f)}'), c => c.charCodeAt(0)))`;
  // відповісти на вікно «Куди додати»: вибрати пункт за назвою і натиснути головну кнопку
  const answer = (pick, name = '') => js(`for (let i = 0; i < 60 && $('askModal').classList.contains('hidden'); i++) await new Promise(r => setTimeout(r, 25));
    const s = $('askSelect'), o = [...s.options].find(o => o.text.startsWith(${JSON.stringify(pick)})); if (!o) return 'немає: ' + [...s.options].map(o => o.text).join(' | ');
    s.value = o.value; s.onchange(); if (${JSON.stringify(name)}) $('askInput').value = ${JSON.stringify(name)};
    window.__opts = [...s.options].map(o => o.text); $('askButtons').querySelector('.primary').click(); return 'ok';`);
  const books = () => js(`return Object.fromEntries(bookCounts())`);
  await js(`closeHelp(); data.songs.length = 0; data.songs.push({ id: 'a1', title: 'Святий, святий, святий', author: '', text: '[Куплет 1]\\nСвятий, святий, святий\\nГосподь наш Бог\\n\\n[Тег]\\nСвятий Господь\\nСвятий Господь', book: 'Наші', num: 1 }, { id: 'a2', title: 'Друга', author: '', text: 'слова другої', book: 'Наші', num: 2 }, { id: 'm1', title: 'Моя', author: '', text: 'мої слова' }); renderSongList();`);

  // імпорт у наявний збірник
  let p = js(`await importSongbooks([${parse('pv.vbm')}])`);
  check('Під час імпорту питає, куди додати', (await answer('Наші')) === 'ok');
  await p;
  check('Імпорт у наявний збірник, нового не створено', JSON.stringify(await books()) === '{"Наші":4}', JSON.stringify(await books()));
  check('Є вибір: новий збірник із файлу, наявні, «Мої пісні», інша назва', (await js(`return __opts`)).length === 4, (await js(`return __opts.join(' | ')`)));
  const nums = await js(`return data.songs.filter(s => s.book === 'Наші').map(s => s.num + ' ' + s.title)`);
  check('Однакова пісня не дублюється, номери продовжуються без повторів', nums.length === 4 && new Set(nums.map(x => x.split(' ')[0])).size === 4 && nums.some(x => x.startsWith('4 ')), nums.join('; '));

  // кілька файлів → один новий збірник
  p = js(`await importSongbooks([${parse('pv.vbm')}, { file: 'два.vbm', book: { title: 'Два', songs: [{ title: 'Ще одна', parts: [{ kind: '1', text: 'рядок' }] }] } }])`);
  await answer('Новий збірник…', 'Разом'); await p;
  check('Кілька файлів одразу — в один новий збірник', (await books())['Разом'] === 4, JSON.stringify(await books()));
  // порожня назва не приймається
  p = js(`await importTexts([{ title: 'Т1', author: '', text: 'раз' }, { title: 'Т2', author: '', text: 'два' }])`);
  await answer('Новий збірник…');
  check('Порожню назву нового збірника не приймає', await js(`return !$('askModal').classList.contains('hidden') && $('askInput').classList.contains('invalid')`));
  await answer('Мої пісні'); await p;
  check('Кілька .txt — у «Мої пісні»', (await js(`return data.songs.filter(s => !s.book).length`)) === 3);

  // об'єднання: зайва копія зникає, а план, закріплене й історія ведуть на ту, що лишилася
  await js(`const twin = data.songs.find(s => s.book === 'Разом' && s.title.startsWith('Святий')).id; window.__twin = twin;
    data.plans.push({ id: 'pl', name: 'П', items: [{ type: 'song', id: twin, title: 'Святий' }] }); data.pins = [twin]; data.history = [{ t: 1, title: 'Святий', item: { type: 'song', id: twin } }]; data.stats.days['2026-01-04'] = { s: { [twin]: 'Святий' }, b: {} };
    await loadItem({ type: 'song', id: twin }); goLive(0, 0); showBooksManager();`);
  await sleep(200); await snap(control(), 'sb-1-manager');
  await js(`[...$('listBody').querySelectorAll('li')].find(li => li.innerText.includes('Разом')).querySelector('button').click()`);
  await sleep(100); await snap(control(), 'sb-2-merge');
  check('«Перенести…» пропонує інші збірники, але не цей самий', (await answer('Наші')) === 'ok' && !(await js(`return __opts`)).some(x => x.startsWith('Разом')));
  await sleep(200);
  const after = await books();
  check('Два збірники стали одним', !after['Разом'] && after['Наші'] === 5, JSON.stringify(after));
  const refs = await js(`const has = id => data.songs.some(s => s.id === id); return [has(__twin), has(data.plans[0].items[0].id), has(data.pins[0]), has(data.history[0].item.id), has(Object.keys(data.stats.days['2026-01-04'].s)[0]), has(live.item.id), live.key === 'song:' + live.item.id, has(current.id)]`);
  check('План, закріплене, історія, статистика й екран не загубили пісню', JSON.stringify(refs) === '[false,true,true,true,true,true,true,true]', JSON.stringify(refs));
  check('Номери в об’єднаному збірнику не повторюються', await js(`const n = data.songs.filter(s => s.book === 'Наші').map(s => s.num); return new Set(n).size === n.length && n.every(Boolean)`));
  await js(`$('toastAction').click()`); await sleep(100);
  check('«Скасувати» повертає обидва збірники', (await books())['Разом'] === 4 && (await books())['Наші'] === 4, JSON.stringify(await books()));

  // перейменування
  p = js(`$('listModal').classList.add('hidden'); showBooksManager(); [...$('listBody').querySelectorAll('li')].find(li => li.innerText.includes('Разом')).querySelectorAll('button')[1].click();`);
  await p; await sleep(80); await js(`$('askInput').value = 'Молодіжні'; $('askButtons').querySelector('.primary').click();`); await sleep(150);
  check('Перейменування збірника', (await books())['Молодіжні'] === 4 && !(await books())['Разом']);
  await js(`$('listModal').classList.add('hidden')`);

  // редактор
  await js(`data.settings.bookFilter = 'Наші'; renderSongList(); openEditor(null); $('edTitle').value = 'Нова пісня зі словами'; $('edText').value = 'слова нової пісні';`);
  await sleep(100); await snap(control(), 'sb-3-editor');
  check('Нова пісня — одразу в той збірник, що відкрито', (await js(`return $('edBook').value`)) === 'Наші');
  await js(`await saveEditor()`);
  check('Збережена пісня в збірнику, з наступним номером, і видно її у списку', await js(`const s = data.songs.find(x => x.title === 'Нова пісня зі словами'); return s.book === 'Наші' && s.num === 5 && $('songList').innerText.includes('Нова пісня зі словами')`));
  await js(`openEditor('m1'); $('edBook').value = 'Молодіжні'; await saveEditor();`);
  check('Пісню з «Моїх» перенесено полем «Збірник»', await js(`const s = data.songs.find(x => x.id === 'm1'); return s.book === 'Молодіжні' && s.num > 0`));
  check('Помилок у пульті немає', (await js('return window.__errCount || 0')) === 0);
  console.log(results.every(Boolean) ? 'SONGBOOKS PASS' : 'SONGBOOKS FAIL');
  await quitSafely();
};
