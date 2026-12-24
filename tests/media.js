// Тести медіа, відео, слайд-шоу, відліку, пошуку в іншій розкладці
const fs = require('fs');
const path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const DIR = (process.env.SV_FIXTURES || '/home/claude') + '/mediatest';

module.exports = async ({ control, output, quitSafely, app }) => {
  const js = c => control().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const oj = c => output().webContents.executeJavaScript(`(() => { ${c} })()`);
  const results = [];
  const check = (name, ok, info = '') => { results.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${name}${info !== '' ? ' — ' + info : ''}`); };
  const waitFor = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch {} await sleep(150); } return false; };

  await js(`closeHelp(); window.__auto = setInterval(() => { if (!$('askModal').classList.contains('hidden')) { const b = $('askButtons').querySelector('.primary') || $('askButtons').lastChild; b.click(); } }, 80);`);

  // --- додавання ---
  const paths = ['photo1.jpg', 'photo2.jpg', 'video.mp4', 'old.avi', 'nope.txt'].map(f => path.join(DIR, f));
  await js(`await addMediaResults(await api.addMediaPaths(${JSON.stringify(paths)}));`);
  const med = await js(`return data.media.map(m => ({ kind: m.kind, name: m.name, thumb: (m.thumb || '').length, dur: m.duration, w: m.w, unsupported: !!m.unsupported }))`);
  check('Фото й відео скопійовано в програму', med.length === 4 && fs.readdirSync(path.join(app.getPath('userData'), 'media')).length === 4, JSON.stringify(med.map(m => m.kind)));
  check('Мініатюри фото і відео створено', med[0].thumb > 1000 && med[2].thumb > 1000, `${med[0].thumb} / ${med[2].thumb} байт`);
  check('Тривалість і розмір відео прочитано', Math.round(med[2].dur) === 8 && med[2].w === 1280, `${med[2].dur} с, ${med[2].w}px`);
  check('Непідтримуваний тип (.txt) відхилено з поясненням', med.every(m => m.name !== 'nope'));

  // --- фото на екран ---
  await js(`setTab('media'); await loadItem({ type: 'media' }, { sel: 0 }); showTarget();`);
  check('Фото показано на телевізорі', await waitFor(() => oj(`const i = [...document.querySelectorAll('#out .sv-img')].find(x => getComputedStyle(x.parentElement).opacity === '1'); return i && i.complete && i.naturalWidth === 1920`)));
  // --- відео ---
  await js(`goLive(2, 2);`);
  check('Відео саме почало грати на телевізорі', await waitFor(() => oj(`const v = document.querySelector('#vbox video'); return v && !v.paused && v.currentTime > 0.5`)));
  check('Пульт бачить час відео', await waitFor(() => js(`return videoSt && videoSt.t > 0.3 && videoSt.d > 7 && !$('videoBar').classList.contains('hidden')`)));
  await js(`videoCmd('pause')`); await sleep(400);
  check('Пауза з пульта', await oj(`return document.querySelector('#vbox video').paused`));
  await js(`videoCmd('seek', { t: 5.5 })`);
  check('Перемотка з пульта (до 5.5 с)', await waitFor(() => oj(`const v = document.querySelector('#vbox video'); return Math.abs(v.currentTime - 5.5) < 0.3`)));
  await js(`videoCmd('volume', { value: 0.3 }); videoCmd('loop', { value: true }); videoCmd('play');`);
  check('Гучність і повтор з пульта', await waitFor(() => oj(`const v = document.querySelector('#vbox video'); return Math.abs(v.volume - 0.3) < 0.01 && v.loop && !v.paused`)));
  // пробіл = пауза для відео
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));`); await sleep(400);
  check('Пробіл ставить відео на паузу', await oj(`return document.querySelector('#vbox video').paused`));
  await js(`videoCmd('play')`); await sleep(700);
  // падіння вікна екрана під час відео
  const tBefore = await oj(`return document.querySelector('#vbox video').currentTime`);
  output().webContents.forcefullyCrashRenderer();
  const back = await waitFor(() => oj(`const v = document.querySelector('#vbox video'); return v && !v.paused && v.currentTime >= ${tBefore - 0.5} && v.volume < 0.5 && v.loop`), 10000);
  check('Вікно екрана впало під час відео → відео продовжилось з того ж місця', back, `було ${tBefore.toFixed(1)} с`);
  // сховати / показати
  await js(`toggleHidden()`); await sleep(400);
  check('«Сховати» ставить відео на паузу й ховає його', await oj(`const v = document.querySelector('#vbox video'); return v.paused && getComputedStyle(document.getElementById('vbox')).opacity === '0'`));
  await js(`toggleHidden()`); await sleep(600);
  check('Повторне «Сховати» продовжує відео', await oj(`return !document.querySelector('#vbox video').paused`));
  // непідтримуваний відеоформат
  await js(`goLive(3, 3)`);
  const errOk = await waitFor(() => js(`return videoSt && (videoSt.error || (videoSt.d > 0))`), 8000);
  const avi = await js(`return videoSt && (videoSt.error ? 'помилка: ' + videoSt.error : 'грає')`);
  check('Старий формат AVI: або грає, або зрозуміле повідомлення', errOk, avi);
  // перехід на пісню прибирає відео
  await js(`setTab('songs'); await loadItem({ type: 'song', id: data.songs[0].id }); goLive(0, 0);`); await sleep(500);
  check('Показ пісні зупиняє й прибирає відео', await oj(`return !document.querySelector('#vbox video')`));

  // --- оголошення і слайд-шоу ---
  await js(`setTab('media'); await addCard(null);`).catch(() => {});
  await js(`clearInterval(window.__auto);`);
  await js(`const p = addCard(null); await new Promise(r => setTimeout(r, 200)); $('askArea').value = 'Після служіння — обід'; $('askButtons').querySelector('.primary').click(); await p;`);
  check('Текстове оголошення додано', await js(`return data.media.some(m => m.kind === 'text' && m.text === 'Після служіння — обід')`));
  await js(`data.settings.loopInterval = 1; startLoop();`);
  const seen = new Set();
  for (let i = 0; i < 40 && (i < 14 || seen.size < 3); i++) { seen.add(await oj(`const l = [...document.querySelectorAll('#out .sv-layer')].find(x => getComputedStyle(x).opacity === '1'); return l ? (l.querySelector('img') ? l.querySelector('img').src.slice(-12) : l.innerText) : ''`)); await sleep(250); }
  check('Слайд-шоу саме змінює фото й оголошення', seen.size >= 3, [...seen].join(' | '));
  const i1 = await js(`return SV.loopIndex(live.slide.loop)`);
  await js(`step(1)`);
  check('Стрілка в слайд-шоу перемикає на наступний', (await js(`return SV.loopIndex(live.slide.loop)`)) === (i1 + 1) % (await js(`return live.slide.loop.items.length`)));
  await js(`startLoop()`);
  check('«Зупинити» слайд-шоу', await js(`return !live.slide`));

  // --- зворотний відлік ---
  await js(`openCdSettings(); $('cdTitle').value = 'Служіння почнеться через'; $('cdEnd').value = 'Ласкаво просимо!'; saveCdSettings(); startCountdown(Date.now() + 65500);`);
  await sleep(600);
  const cd = await oj(`return document.querySelector('#out').innerText`);
  check('Відлік на телевізорі', /Служіння почнеться через\s*1:0[4-6]/.test(cd), cd.replace(/\n/g, ' '));
  check('Відлік видно в мініатюрі пульта', /Відлік · 1:0/.test(await js(`return $('liveLabel').textContent`)));
  await js(`startCountdown(Date.now() + 1500)`);
  check('Після нуля — «Ласкаво просимо!»', await waitFor(() => oj(`return document.querySelector('#out').innerText.includes('Ласкаво просимо!')`), 5000));
  check('Час, що минув, відхиляється', await js(`const n = live.slide; startCountdown(Date.now() - 1000); return live.slide === n`));

  // --- план з медіа ---
  await js(`data.plans = []; data.settings.activePlan = null; await loadItem({ type: 'media' }, { sel: 1 }); await addToPlan(); await loadItem({ type: 'song', id: data.songs[0].id }); await openPlanItem(0);`);
  check('Фото в плані служіння відкривається на своєму місці', await js(`return current.type === 'media' && sel === 1 && activePlan().items[0].type === 'media'`));

  // --- видалення ---
  const before = fs.readdirSync(path.join(app.getPath('userData'), 'media')).length;
  await js(`window.__auto = setInterval(() => { if (!$('askModal').classList.contains('hidden')) [...$('askButtons').children].find(b => b.textContent === 'Видалити').click(); }, 60); await deleteMedia(data.media[1]); clearInterval(window.__auto);`);
  await sleep(300);
  check('Видалення медіа прибирає і файл', fs.readdirSync(path.join(app.getPath('userData'), 'media')).length === before - 1);

  // --- інша розкладка ---
  await js(`data.songs.push({ id: 'vb', title: 'Велика благодать', author: '', text: 'Велика благодать Христа', created: 1 }); setTab('songs'); $('songSearch').value = 'dtkbrf'; renderSongList();`);
  const lay = await js(`return [$('songList').innerText, $('songCount').textContent]`);
  check('Пошук «dtkbrf» знаходить «Велика благодать»', lay[0].includes('Велика благодать'), lay[1]);
  await js(`$('songSearch').value = ''; renderSongList(); setTab('bible');`);
  check('Посилання «sd 3:16» (англ. розкладка) → Ів 3:16', await js(`await goToRef('sd 3:16'); return currentTitle`) === 'Від Івана 3');
  check('Помилок у пульті немає', (await js('return window.__errCount || 0')) === 0, await js('return window.__errCount || 0'));
  console.log(results.every(Boolean) ? 'MEDIA PASS' : 'MEDIA FAIL');
  await quitSafely();
};
