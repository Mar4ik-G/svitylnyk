// Слухання через вікно пульта (так працює Windows). «Мікрофон» — файл, його дає сам Chromium:
//   SV_TEST=1 SV_NO_OUTPUT=1 SV_SPEECH_WEB=1 SV_USERDATA=… SV_TEST_FILE=$PWD/tests/listen-web.js npx electron . --no-sandbox --use-fake-device-for-media-stream --use-file-for-fake-audio-capture=/шлях/file.wav
// Без --no-sandbox Chromium не може прочитати файл і дає тишу. SV_RESULT — куди ще записати результат (у Windows програма не має консолі).
// SV_TAP=1 — звук має дати помічник audiotap, а не вікно.
// SV_SILENT_LEFT=1 — у файлі мова лише в правому каналі: лівий має мовчати. SV_EXPECT — вираз, який має бути серед підказок.
const fs = require('fs');
const out = (...a) => { const s = a.join(' '); console.log(s); if (process.env.SV_RESULT) fs.appendFileSync(process.env.SV_RESULT, s + '\n'); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = async ({ app, control, quitSafely }) => {
  const js = c => control().webContents.executeJavaScript(`(async () => { ${c} })()`);
  let bad = 0; const check = (n, ok, i = '') => { if (!ok) bad++; out(`${ok ? '✅' : '❌'} ${n}${i !== '' ? ' — ' + i : ''}`); };
  await js(`closeHelp(); $('helpModal').classList.add('hidden'); window.__t = []; window.__h = []; window.__time = []; api.onSpeech(m => { if (m.type === 'text') __t.push(m.text); if (m.type === 'timing') __time.push(m.took.toFixed(1) + 'с/' + m.sec.toFixed(1) + 'с'); }); const f = lsAdd; lsAdd = async (...a) => { const r = await f(...a); if (r) __h.push(r.ref); return r; }; $('btnListen').click();`); await sleep(1500);
  const info = await js(`return listen.info`);
  check('Рушій і швидка модель на місці', info.web === !process.env.SV_TAP && info.engine && info.models.fast.ok, JSON.stringify(info.models));
  check('Є звукові входи', info.devices.length > 0, info.devices.map(d => `${d.name}: ${d.channels}`).join(', '));
  const start = async ch => { await js(`__t.length = 0; $('lsChannel').value = '${ch}'; $('lsModel').value = 'fast'; $('lsChannel').onchange(); if (listen.state === 'off') $('lsToggle').click();`); const t = Date.now(); while (Date.now() - t < 40000 && await js(`return listen.state`) !== 'on') await sleep(250); return ((Date.now() - t) / 1000).toFixed(1) + ' с ' + await js(`return listen.error || ''`); };
  if (process.env.SV_SILENT_LEFT) { const s = await start(1); check('Слухає лівий канал', await js(`return listen.state`) === 'on', s); await sleep(9000); check('Лівий канал мовчить', !(await js(`return __t.length`))); }
  const s = await start(process.env.SV_SILENT_LEFT ? 2 : process.env.SV_TAP ? 1 : 0); check('Слухає', await js(`return listen.state`) === 'on', s);
  const t = Date.now(), want = +process.env.SV_SECONDS || 50;
  while (Date.now() - t < want * 1000) { await sleep(1000); if (!process.env.SV_EXPECT && await js(`return __t.length`) >= 2) break; }
  const text = await js(`return __t.join(' | ')`), heard = await js(`return __h.join(' | ')`);
  check('Текст розпізнано', text.length > 10, text); out('   підказки:', heard || '—', '\n   час:', await js(`return __time.join(' ')`), await js(`return $('lsTiming').textContent`));
  if (process.env.SV_EXPECT) check('Підказки ті, що треба', process.env.SV_EXPECT.split(';').every(e => new RegExp(e, 'i').test(heard)));
  await js(`$('lsToggle').click()`); await sleep(700); check('Зупинилось і відпустило мікрофон', await js(`return listen.state === 'off' && lsCap === null`)); check('Без помилок', await js(`return !window.__errCount`));
  out(bad ? `❌ помилок: ${bad}` : 'Усе добре'); process.exitCode = bad ? 1 : 0; if (bad) { app.exit(1); return; } await quitSafely();
};
