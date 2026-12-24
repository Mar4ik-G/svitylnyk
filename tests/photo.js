const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const D = (process.env.SV_FIXTURES || '/home/claude') + '/mediatest/';
module.exports = async ({ control, output, quitSafely, dataFile }) => {
  const wc = control().webContents;
  const js = c => wc.executeJavaScript(`(async () => { ${c} })()`);
  const oj = c => output().webContents.executeJavaScript(`(() => { ${c} })()`);
  const results = [];
  const check = (n, ok, info = '') => { results.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${n}${info !== '' ? ' — ' + info : ''}`); };
  const waitFor = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch {} await sleep(120); } return false; };
  const outImg = `const l = [...document.querySelectorAll('#out .sv-layer')].find(x => getComputedStyle(x).opacity === '1'); const i = l && l.querySelector('.sv-img');`;

  // вікно екрана — тих самих пропорцій, що й дисплей (на телевізорі воно на весь екран)
  if (!output().isFullScreen()) { const r = await js(`return outRes.width / outRes.height`); output().setContentSize(960, Math.round(960 / r)); await sleep(300); }
  await js(`closeHelp(); await addMediaResults(await api.addMediaPaths(['${D}vertical.jpg', '${D}photo1.jpg', '${D}vertical.mp4']));
    setTab('media'); await loadItem({ type: 'media' }, { sel: 0 }); showTarget();`);
  await waitFor(() => oj(`${outImg} return i && i.complete && i.naturalWidth > 0`));
  const r0 = await oj(`${outImg} const r = i.getBoundingClientRect(); window.__img = i; return [Math.round(r.width), Math.round(r.height), innerWidth, innerHeight]`);
  check('Вертикальне фото вміщено повністю (висота = висоті екрана)', Math.abs(r0[1] - r0[3]) <= 1 && r0[0] < r0[2] / 2, JSON.stringify(r0));
  check('Інструменти фото з’явились під «На екрані»', await js(`return !$('ptLive').classList.contains('hidden') && $('ptLive').querySelector('.zv').textContent === '100%'`));
  await js(`photoAction('live', 'rotr')`); await sleep(400);
  const r1 = await oj(`${outImg} const r = i.getBoundingClientRect(); return [i.style.transform, Math.round(r.width), Math.round(r.height), i === window.__img]`);
  check('Поворот праворуч на телевізорі (без миготіння — той самий кадр)', r1[0].includes('rotate(90deg)') && r1[3], JSON.stringify(r1));
  check('Повернуте фото лягло горизонтально і вміщене', Math.abs(r1[2] - r0[3]) <= 1 || Math.abs(r1[1] - r0[2]) <= 1, `${r1[1]}×${r1[2]}`);
  await js(`photoAction('live', 'rotl')`);
  await js(`photoAction('live', 'zin')`); await sleep(300);
  const r2 = await oj(`${outImg} return Math.round(i.getBoundingClientRect().height)`);
  check('Збільшення ×1.15', Math.abs(r2 - r0[1] * 1.15) <= 2, `${r0[1]} → ${r2}`);
  await js(`photoAction('live', 'fill')`); await waitFor(() => oj(`${outImg} return Math.abs(i.getBoundingClientRect().width - innerWidth) <= 1`), 3000);
  const r3 = await oj(`${outImg} const r = i.getBoundingClientRect(); return [Math.round(r.width), innerWidth]`);
  check('«Заповнити екран» — фото на всю ширину', Math.abs(r3[0] - r3[1]) <= 1, JSON.stringify(r3));
  // перетягування мишкою по віконцю «На екрані»
  const c = await js(`const r = $('monLive').getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2), Math.round(r.height)]`);
  wc.sendInputEvent({ type: 'mouseDown', x: c[0], y: c[1], button: 'left', clickCount: 1 });
  for (let k = 1; k <= 8; k++) { wc.sendInputEvent({ type: 'mouseMove', x: c[0], y: c[1] + k * 6, button: 'left' }); await sleep(30); }
  wc.sendInputEvent({ type: 'mouseUp', x: c[0], y: c[1] + 48, button: 'left', clickCount: 1 });
  await sleep(400);
  const py = await js(`return data.media[0].py`);
  const tr = await oj(`${outImg} return i.style.transform`);
  check('Перетягування мишкою зсуває фото на телевізорі', py > 0.1 && /translate\(0px, [1-9]/.test(tr), `py=${py.toFixed(2)} ${tr}`);
  // колесо миші
  const z0 = await js(`return curZoom(data.media[0])`);
  wc.sendInputEvent({ type: 'mouseWheel', x: c[0], y: c[1], deltaX: 0, deltaY: 120, wheelTicksY: 1, canScroll: true }); await sleep(300);
  const z1 = await js(`return curZoom(data.media[0])`);
  check('Колесо миші змінює масштаб', Math.abs(z1 - z0) > 0.01, `${z0.toFixed(2)} → ${z1.toFixed(2)}`);
  await js(`flushSave()`);
  const saved = JSON.parse(fs.readFileSync(dataFile(), 'utf8')).media[0];
  check('Налаштування фото збережено', saved.zoom > 1 && saved.py > 0.1, `zoom ${saved.zoom.toFixed(2)}, py ${saved.py.toFixed(2)}`);
  // перегляд: інструменти змінюють лише фото в перегляді
  await js(`sel = selEnd = 1; renderSlides(); renderMonitors(); photoAction('prev', 'rotr');`);
  check('Інструменти під «Перегляд» міняють фото в перегляді, а не на екрані', await js(`return data.media[1].rot === 90 && data.media[0].rot === 0`));
  await js(`photoAction('prev', 'reset'); photoAction('live', 'reset');`); await sleep(300);
  check('«Скинути» повертає як було', await js(`return !data.media[0].zoom && !data.media[0].py && !data.media[0].rot`));
  // вертикальне відео
  await js(`goLive(2, 2)`);
  await waitFor(() => oj(`const v = document.querySelector('#vbox video'); return v && v.readyState > 1`));
  const v0 = await oj(`const r = document.querySelector('#vbox video').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), innerHeight]`);
  check('Вертикальне відео вміщене правильно', Math.abs(v0[1] - v0[2]) <= 1 && v0[0] < v0[1], JSON.stringify(v0));
  await js(`photoAction('live', 'rotr')`); await sleep(300);
  check('Поворот вертикального відео', await oj(`return document.querySelector('#vbox video').style.transform.includes('rotate(90deg)')`));
  check('Відео при цьому грає далі', await oj(`return !document.querySelector('#vbox video').paused`));

  // --- відлік з повідомленнями ---
  await js(`openCdSettings(); $('cdTitle').value = 'Служіння почнеться через'; $('cdMsgs').value = 'Вимкніть, будь ласка, телефони\\nЛаскаво просимо!'; $('cdEvery').value = '5'; $('cdQuiet').value = '30'; $('cdEnd').value = 'Почали!'; saveCdSettings();`);
  check('Налаштування відліку збережено', await js(`return data.settings.cdMessages.split('\\n').length === 2 && data.settings.cdQuiet === 30 && /2 повідомлення/.test($('cdInfo').textContent)`), await js(`return $('cdInfo').textContent`));
  await js(`startCountdown(Date.now() + 120500)`); await sleep(500);
  const a1 = await oj(`return document.querySelector('#out').innerText`);
  check('Під таймером повідомлення', a1.includes('Служіння почнеться через') && /2:0[01]/.test(a1) && a1.includes('Вимкніть, будь ласка, телефони'), a1.replace(/\n/g, ' | '));
  await sleep(5200);
  const a2 = await oj(`return document.querySelector('#out').innerText`);
  check('Повідомлення змінюються по черзі', a2.includes('Ласкаво просимо!') && !a2.includes('Вимкніть'), a2.replace(/\n/g, ' | '));
  await js(`startCountdown(Date.now() + 32000)`); await sleep(400);
  const b1 = await oj(`return document.querySelector('#out').innerText`);
  await sleep(2500);
  const b2 = await oj(`return document.querySelector('#out').innerText`);
  check('В останні 30 секунд — лише таймер', b1.includes('Вимкніть') && !b2.includes('Вимкніть') && !b2.includes('Служіння') && /0:(29|30)/.test(b2), `${b1.replace(/\n/g, ' | ')}  →  ${b2.replace(/\n/g, ' | ')}`);
  await js(`openCdSettings(); $('cdQuiet').value = '0'; saveCdSettings();`); await sleep(400);
  check('Зміна налаштувань під час відліку одразу на екрані', (await oj(`return document.querySelector('#out').innerText`)).includes('Служіння'));
  await js(`openCdSettings(); $('cdMsgs').value = ''; saveCdSettings(); startCountdown(Date.now() + 90000);`); await sleep(400);
  const e1 = await oj(`return document.querySelector('#out').innerText`);
  check('Без повідомлень — просто текст і таймер', e1.includes('Служіння') && e1.includes('1:3') && e1.split('\n').filter(Boolean).length === 2, e1.replace(/\n/g, ' | '));
  check('Помилок у пульті немає', (await js('return window.__errCount || 0')) === 0);
  console.log(results.every(Boolean) ? 'PHOTO PASS' : 'PHOTO FAIL');
  await quitSafely();
};
