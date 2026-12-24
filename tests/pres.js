const fs = require('fs'), path = require('path');
const { globalShortcut } = require('electron');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const D = (process.env.SV_FIXTURES || '/home/claude') + '/prestest/';
const PRES = process.platform === 'linux' ? 'pptx' : 'pdf';   // на Mac не чіпаємо Keynote й PowerPoint
const shot = require('./shot.js');
module.exports = async ({ control, output, quitSafely, dataFile }) => {
  const wc = control().webContents;
  const js = c => wc.executeJavaScript(`(async () => { ${c} })()`);
  const oj = c => output().webContents.executeJavaScript(`(() => { ${c} })()`);
  const res = []; const check = (n, ok, i = '') => { res.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${n}${i !== '' ? ' — ' + i : ''}`); };
  const waitFor = async (fn, ms = 60000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch {} await sleep(200); } return false; };
  const outIs = async (needle) => { await waitFor(async () => (await oj(outSrc)).includes(needle), 3000); return (await oj(outSrc)).includes(needle); };
  const key = async k => { wc.focus(); wc.sendInputEvent({ type: 'keyDown', keyCode: k }); wc.sendInputEvent({ type: 'keyUp', keyCode: k }); await sleep(350); };
  const outSrc = `const l = [...document.querySelectorAll('#out .sv-layer')].find(x => getComputedStyle(x).opacity === '1'); const i = l && l.querySelector('.sv-img'); return i ? decodeURIComponent(i.src) : ''`;
  await js(`closeHelp(); $('helpModal').classList.add('hidden');`);
  check('Порожня вкладка з підказкою', await js(`setTab('pres'); return $('presList').innerText.includes('PowerPoint') && $('presList').innerText.includes('Claude')`));
  const t0 = Date.now();
  await js(`await importPresentations(['${D}Проповідь.${PRES}'])`);
  const p1 = await js(`return data.presentations[0] && { name: data.presentations[0].name, n: data.presentations[0].pages.length, w: data.presentations[0].pages[0].w, h: data.presentations[0].pages[0].h }`);
  check('PowerPoint (.pptx) перетворено на слайди', p1 && p1.n === 6 && p1.name === 'Проповідь', JSON.stringify(p1) + ` за ${((Date.now() - t0) / 1000).toFixed(1)} с`);
  check('Якість слайда 2560×1440', p1 && p1.w === 2560 && p1.h === 1440);
  const md = path.join(path.dirname(dataFile()), 'media');
  check('Файли слайдів збережено', fs.readdirSync(md).filter(f => f.startsWith('pr-')).length === 12);
  await js(`await importPresentations(['${D}Оголошення 4x3.pdf'])`);
  const p2 = await js(`const p = data.presentations[0]; return { n: p.pages.length, r: p.pages[0].w / p.pages[0].h }`);
  check('PDF 4:3 додано, пропорції збережено', p2.n === 3 && Math.abs(p2.r - 4 / 3) < 0.01, JSON.stringify(p2));
  check('Список презентацій', await js(`return $('presList').querySelectorAll('li').length === 2 && $('presList').innerText.includes('6 слайдів')`));
  // відкрити й показати
  await js(`$('presList').querySelectorAll('li')[1].click()`); await sleep(400);
  check('Слайди сіткою з мініатюрами', await js(`return $('slides').classList.contains('pres') && $('slides').querySelectorAll('.slide img').length === 6`));
  await js(`goLive(0, 0)`);
  await waitFor(async () => (await oj(outSrc)).includes('-001.jpg'), 5000);
  check('Слайд 1 на телевізорі', (await oj(outSrc)).includes('-001.jpg'));
  check('Клікер-клавіші зареєстровано на час показу', globalShortcut.isRegistered('PageDown') && globalShortcut.isRegistered('PageUp'));
  await key('PageDown'); const i1 = await js(`return live.index`); await key('PageDown');
  check('PageDown (клікер) → слайд 3', (await outIs('-003.jpg')) && await js(`return live.index === 2`), `після 1-го: ${i1}, після 2-го: ${await js('return live.index')}, ${await oj(outSrc)}`);
  await key('PageUp');
  check('PageUp (клікер) → слайд 2', await js(`return live.index === 1`));
  // пульт показує номер
  check('Підпис «слайд 2 з 6»', await js(`return $('liveLabel').textContent.includes('слайд 2 з 6')`), await js(`return $('liveLabel').textContent`));
  // курсор у пошуку — клікер усе одно працює
  await js(`setTab('songs'); $('songSearch').focus();`);
  await key('PageDown');
  check('Курсор у полі пошуку — клікер гортає', await js(`return live.index === 2`));
  // оператор відкрив пісню і редактор, а проповідник гортає (сигнал від глобальної клавіші)
  await js(`await loadItem({ type: 'song', id: data.songs[0].id }); openEditor(data.songs[0].id);`);
  control().webContents.send('remote-key', { key: 'PageDown', code: 'PageDown', clicker: true }); await sleep(400);
  check('Відкрито іншу пісню й редактор — клікер гортає презентацію', await js(`return live.index === 3 && live.key.startsWith('pres:')`) && (await outIs('-004.jpg')), await js(`return live.index + ' ' + live.key`));
  await js(`closeEditor()`);
  // чорний екран і повернення
  await js(`document.activeElement && document.activeElement.blur()`);
  await js(`handleKey({ key: 'b', code: 'KeyB' })`); await sleep(300);
  check('B — вимкнути екран', await js(`return black`), await js(`return [anyModalOpen(), document.activeElement.tagName, black].join(' ')`));
  control().webContents.send('remote-key', { key: 'PageDown', code: 'PageDown', clicker: true }); await sleep(300);
  check('Наступне натискання клікера вмикає екран (без пропуску слайда)', await js(`return !black && live.index === 3`));
  // кінець
  for (let i = 0; i < 4; i++) control().webContents.send('remote-key', { key: 'PageDown', code: 'PageDown', clicker: true });
  await sleep(500);
  check('На останньому слайді далі не йде', await js(`return live.index === 5`));
  // F5: показати вибрану презентацію
  await js(`setTab('pres'); $('presList').querySelectorAll('li')[0].click();`); await sleep(300);
  await key('F5');
  check('F5 (кнопка запуску) показує іншу презентацію', await js(`return live.key === 'pres:' + data.presentations[0].id && live.index === 0`));
  // план
  await js(`addToPlan()`);
  check('Презентацію додано в план', await js(`return activePlan().items.some(i => i.type === 'pres')`));
  await js(`await openPlanItem(activePlan().items.findIndex(i => i.type === 'pres'))`);
  check('Відкривається з плану', await js(`return current.type === 'pres'`));
  // пісня на екрані — клікер-клавіші звільнено
  await js(`await loadItem({ type: 'song', id: data.songs[0].id }); goLive(0, 0);`); await sleep(300);
  check('Коли на екрані пісня — PageUp/PageDown знову вільні для інших програм', !globalShortcut.isRegistered('PageDown'));
  await js(`$('clickerGlobal').checked = false; $('clickerGlobal').onchange({ target: $('clickerGlobal') }); await loadItem({ type: 'pres', id: data.presentations[1].id }); goLive(0, 0);`); await sleep(300);
  check('Опцію можна вимкнути', !globalShortcut.isRegistered('PageDown'));
  await js(`$('clickerGlobal').checked = true; $('clickerGlobal').onchange({ target: $('clickerGlobal') });`); await sleep(200);
  check('…і ввімкнути знову', globalShortcut.isRegistered('PageDown'));
  // скріншот
  await js(`setTab('pres'); goLive(2, 2); $('toast').classList.add('hidden');`); await sleep(1500);
  await js(`$('toast').classList.add('hidden')`);
  await shot(control(), 'shot-33-pres');
  await shot(output(), 'shot-33b-tv');
  // непідтримуваний файл
  const bad = await js(`return await api.presToPdf('${D}nothing.txt')`);
  check('Непідтримуваний файл — зрозуміла помилка', !bad.ok && /не підтримується/.test(bad.error), bad.error);
  // видалення
  await js(`goLive(0, 0); await loadItem({ type: 'song', id: data.songs[0].id }); goLive(0,0); deletePresentation(data.presentations[0]);`); await sleep(500);
  await js(`[...$('askModal').querySelectorAll('button')].find(b => b.textContent.includes('Видалити')).click()`); await sleep(800);
  check('Видалення прибирає файли', await js(`return data.presentations.length === 1`) && fs.readdirSync(md).filter(f => f.startsWith('pr-')).length === 12);
  await js(`flushSave()`);
  check('Збережено у файлі', JSON.parse(fs.readFileSync(dataFile(), 'utf8')).presentations.length === 1);
  check('Помилок немає', (await js('return window.__errCount || 0')) === 0);
  console.log(res.every(Boolean) ? 'PRES PASS' : 'PRES FAIL');
  await quitSafely();
};
