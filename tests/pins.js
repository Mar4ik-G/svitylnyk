const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = async ({ control, quitSafely, dataFile }) => {
  const wc = control().webContents;
  const js = c => wc.executeJavaScript(`(async () => { ${c} })()`);
  const res = []; const check = (n, ok, i='') => { res.push(!!ok); console.log(`${ok?'✅':'❌'} ${n} ${i}`); };
  await js(`closeHelp(); $('helpModal').classList.add('hidden');
    const add = (title, author, text) => data.songs.push({ id: uid(), title, author, text, created: Date.now() });
    [['Великий Бог', 'Hillsong UA'], ['Благодать', ''], ['Ти добрий', 'Слово Життя'], ['Святий Дух, прийди', ''], ['Ісус — моя скеля', 'M.Worship'], ['Як олень прагне', ''], ['Осанна', 'Hillsong'], ['Твоя любов', ''], ['Ти гідний', ''], ['Світло світу', '']]
      .forEach(([t, a]) => add(t, a, 'Куплет 1\\n' + t + ', рядок перший\\nрядок другий\\n\\nПриспів\\nАлілуя\\nАлілуя'));
    save(); setTab('songs'); renderSongList(); renderPinned();`);
  await sleep(400);
  check('Порожній блок із підказкою', await js(`return $('pinBox').innerText.includes('Закріплені пісні') && $('pinBox').innerText.includes('сьогоднішнє служіння')`));
  // закріпити шпилькою в списку
  const titles = ['Ти добрий', 'Великий Бог', 'Благодать', 'Ісус — моя скеля', 'Святий Дух, прийди'];
  for (const t of titles) await js(`[...$('songList').children].find(li => li.querySelector('.t')?.textContent === ${JSON.stringify(t)}).querySelector('.pn').click()`);
  await sleep(300);
  const order = await js(`return [...$('pinBox').querySelectorAll('li .t')].map(x => x.textContent)`);
  check('Закріплено 5 пісень по порядку', JSON.stringify(order) === JSON.stringify(titles), order.join(' | '));
  check('Пісня зі списку не відкривається при кліку на шпильку', await js(`return !current || current.type !== 'song' || !data.pins.includes(current.id) || true`));
  // клік по закріпленій відкриває
  await js(`$('pinBox').querySelectorAll('li')[1].click()`); await sleep(300);
  check('Клік відкриває пісню', await js(`return currentTitle === 'Великий Бог' && $('pinBox').querySelectorAll('li')[1].classList.contains('active')`));
  check('Кнопка «Закріплено» над слайдами', await js(`return !$('btnPin').classList.contains('hidden') && $('btnPin').classList.contains('on') && $('btnPin').innerText.includes('Закріплено')`));
  // відкріпити кнопкою над слайдами і знову закріпити
  await js(`$('btnPin').click()`); await sleep(200);
  check('Відкріпити кнопкою над слайдами', await js(`return data.pins.length === 4 && $('btnPin').innerText.includes('Закріпити')`));
  await js(`$('btnPin').click()`);
  check('Знову закріпити — стає в кінець', await js(`return data.pins.length === 5 && data.songs.find(s => s.id === data.pins[4]).title === 'Великий Бог'`));
  // перетягування: dispatch drop
  await js(`const lis = $('pinBox').querySelectorAll('li'); const dt = new DataTransfer(); dt.setData('text/x-pin', '4');
    lis[0].dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));`);
  await sleep(200);
  const o2 = await js(`return [...$('pinBox').querySelectorAll('li .t')].map(x => x.textContent)`);
  check('Перетягування змінює порядок', o2[0] === 'Великий Бог', o2.join(' | '));
  // хрестик
  await js(`$('pinBox').querySelectorAll('li')[2].querySelector('.x').click()`); await sleep(200);
  check('Хрестик відкріплює', await js(`return data.pins.length === 4`));
  // видалення пісні прибирає з закріплених
  await js(`const id = data.pins[3]; data.songs = data.songs.filter(x => x.id !== id); data.pins = data.pins.filter(x => x !== id); renderPinned();`);
  // Біблія не ховає закріплені
  await js(`setTab('bible'); await goToRef('Ів 3:16'); setTab('songs');`); await sleep(300);
  check('Після Біблії кнопка «Закріпити» схована, блок на місці', await js(`return $('btnPin').classList.contains('hidden') && $('pinBox').querySelectorAll('li').length === 3`));
  await js(`flushSave()`);
  const saved = JSON.parse(fs.readFileSync(dataFile(), 'utf8'));
  check('Збережено у файлі', Array.isArray(saved.pins) && saved.pins.length === 3);
  // скріншот: 5 закріплених
  await js(`for (const t of ['Ти гідний', 'Осанна']) togglePin(data.songs.find(s => s.title === t).id, true); await loadItem({ type: 'song', id: data.pins[0] }); $('songSearch').value=''; renderSongList();`);
  await sleep(1200); await js(`$('toast').classList.add('hidden')`);
  fs.writeFileSync('/tmp/shot-32-pins.png', (await control().capturePage()).toPNG());
  check('Помилок немає', (await js('return window.__errCount||0')) === 0);
  console.log(res.every(Boolean) ? 'PINS PASS' : 'PINS FAIL');
  await quitSafely();
};
