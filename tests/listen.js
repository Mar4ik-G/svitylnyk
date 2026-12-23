// Слухання від звуку до підказки (macOS, потрібні whisper-cpp і модель):
//   SV_TEST=1 SV_USERDATA=$(mktemp -d) SV_TEST_FILE=$PWD/tests/listen.js SV_AUDIOTAP=$PWD/tests/fake-audiotap SV_FAKE_PCM=/tmp/listen.pcm npx electron .
// SV_NO_OUTPUT=1 — не відкривати вікно на телевізорі. Модель береться з SV_SPEECH_MODEL. Мову читає голос Lesya, рівень — тихий, як на справжньому пульті.
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SAY = ['Доброго ранку, брати і сестри. Сьогодні поговоримо про довіру.', 'Відкриймо Євангелію від Івана, третій розділ, шістнадцятий вірш.', 'А тепер послання до Римлян, восьмий розділ.', 'Це дуже важливий розділ. Читаємо двадцять восьмий вірш.', 'Господь то мій пастир, тому в недостатку не буду, на пасовиськах зелених оселить мене.', 'І от в Біблії написано, Ісусові учні підійшли до Нього і запитали, чому ти притчами розмовляєш з людьми? Ну от і маємо такий собі віршець.'];
module.exports = async ({ control, quitSafely }) => {
  const wc = control().webContents, js = c => wc.executeJavaScript(`(async () => { ${c} })()`);
  let bad = 0; const check = (n, ok, i = '') => { if (!ok) bad++; console.log(`${ok ? '✅' : '❌'} ${n}${i !== '' ? ' — ' + i : ''}`); };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svl-')), parts = [Buffer.alloc(32000)];
  SAY.forEach((t, i) => { const f = path.join(dir, i + '.wav'); execFileSync('say', ['-v', 'Lesya', '-o', f, '--data-format=LEI16@16000', t]); const b = fs.readFileSync(f); parts.push(b.subarray(b.indexOf('data') + 8), Buffer.alloc(35200)); });
  const pcm = Buffer.concat(parts); let peak = 1;
  for (let i = 0; i + 1 < pcm.length; i += 2) peak = Math.max(peak, Math.abs(pcm.readInt16LE(i)));
  for (let i = 0; i + 1 < pcm.length; i += 2) pcm.writeInt16LE(Math.round(pcm.readInt16LE(i) / peak * 600 + (Math.random() - 0.5) * 6), i);   // піки −35 дБ
  fs.writeFileSync(process.env.SV_FAKE_PCM, pcm);
  await js(`closeHelp(); $('helpModal').classList.add('hidden'); $('btnListen').click();`); await sleep(500);
  check('Сам вибрав пульт, а не мікрофон', await js(`return $('lsDevice').value`) === 'desk');
  await js(`$('lsChannel').value = '15'; $('lsChannel').onchange();`);
  const LIVE = `return JSON.stringify([live.key, live.index, live.end, live.slide && live.slide.text, hidden, black])`, before = await js(LIVE);
  await js(`window.__human = []; for (const t of ['click', 'keydown']) document.addEventListener(t, e => { if (e.isTrusted) __human.push(t + ':' + (e.key || e.target.textContent.trim().slice(0, 30))); }, true); const g = goLive; goLive = (...a) => { __human.push('goLive'); return g(...a); }; window.__heard = []; const f = lsAdd; lsAdd = async (...a) => { const r = await f(...a); if (r) __heard.push(r.ref + ' ' + r.how); return r; }; $('lsToggle').click();`);
  const t0 = Date.now(); for (let i = 0; i < 100 && await js(`return listen.state`) !== 'on'; i++) await sleep(250);
  check('Слухає', await js(`return listen.state`) === 'on', await js(`return listen.error || ''`) || ((Date.now() - t0) / 1000).toFixed(1) + ' с');
  await sleep(4000); fs.writeFileSync(path.join(os.tmpdir(), 'listen-1.png'), (await control().capturePage()).toPNG());
  await sleep(pcm.length / 32 - 4000 + 3500);
  const heard = await js(`return __heard`), refs = await js(`return listen.items.map(x => x.ref)`);
  console.log('   текст:', await js(`return listen.text.join(' | ')`)); console.log('   почуто:', heard.join(' | '));
  check('Івана 3:16', heard.some(x => /Іван\S* 3:16 ref/.test(x)));
  check('Римлян 8, а вірш 28 — у наступній фразі', heard.some(x => /римлян 8:28 ref/i.test(x)) && !refs.some(x => /римлян 8$/i.test(x)));
  check('Цитата з Псалма 23', heard.some(x => /Псал\S* 23:[12] quote/.test(x)));
  check('Переказ Мт 13:10 — у двох верхніх підказках', refs.slice(0, 2).some(x => /Мат\S* 13:10$/.test(x)), refs.join(' | '));
  check('Нічого зайвого', heard.length <= 9, heard.length);
  const now = await js(LIVE); check('На екран саме нічого не вийшло', now === before, now === before ? '' : before + ' → ' + now + ' · людина натискала: ' + await js(`return __human.join(', ')`));
  await js(`$('listenPop').classList.add('hidden')`); await sleep(200);
  fs.writeFileSync(path.join(os.tmpdir(), 'listen-2.png'), (await control().capturePage()).toPNG());
  await js(`[...document.querySelectorAll('.hd-item')].find(e => /3:16/.test(e.textContent)).click()`); await sleep(600);
  check('Клік відкриває вірш у перегляді', await js(`return current.type === 'bible' && current.book === 42 && current.ch === 3 && sel === 15`));
  await js(`[...document.querySelectorAll('.hd-item')].find(e => /8:28/.test(e.textContent)).querySelector('button').click()`); await sleep(600);
  check('«На екран» показує вірш', await js(`return live.item && live.item.book === 44 && live.index === 27`));
  await js(`$('lsToggle').click()`); await sleep(500);
  check('Зупинилось', await js(`return listen.state`) === 'off');
  check('Без помилок', await js(`return !window.__errCount`));
  console.log(bad ? `❌ помилок: ${bad}` : 'Усе добре'); fs.rmSync(dir, { recursive: true }); await quitSafely();
};
