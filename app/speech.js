// Слухання проповідника: звук → фрази → текст. Усе працює на цьому комп'ютері, звук нікуди не надсилається й не зберігається.
//   звук дає native/audiotap (macOS і Windows, будь-який канал), а якщо його немає — вікно пульта (src/tapworklet.js, лише 2 канали); тут ділимо його на фрази за паузами;
//   whisper-server (whisper.cpp) на 127.0.0.1 перетворює фразу на текст.
const { spawn, execFile } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const HF = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/';
const MODELS = {
  exact: { file: 'ggml-large-v3-turbo-q5_0.bin', size: 574041195, sha256: '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2' },
  fast: { file: 'ggml-small-q5_1.bin', size: 190085487, sha256: 'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb' }
};
const RATE = 16000, FRAME = 480;           // 30 мс
const db = x => x > 0 ? 20 * Math.log10(x) : -100;

// Ділить потік на фрази. Поріг пристосовується до шуму каналу: рівні на пультах дуже різні.
class Phrases {
  constructor(onPhrase, onLevel) { this.onPhrase = onPhrase; this.onLevel = onLevel; this.rest = Buffer.alloc(0); this.floor = null; this.pre = []; this.cur = null; this.lv = -100; this.n = 0; }
  feed(chunk) {
    let b = this.rest.length ? Buffer.concat([this.rest, chunk]) : chunk, i = 0;
    for (; i + FRAME * 2 <= b.length; i += FRAME * 2) this.frame(b.subarray(i, i + FRAME * 2));
    this.rest = Buffer.from(b.subarray(i));
  }
  frame(f) {
    let s = 0; for (let i = 0; i < f.length; i += 2) { const v = f.readInt16LE(i) / 32768; s += v * v; }
    const lv = Math.max(-90, db(Math.sqrt(s / FRAME)));
    if (this.floor == null) this.floor = Math.min(lv, -60);
    this.floor = lv < this.floor ? this.floor + (lv - this.floor) * 0.2 : this.floor + (this.cur ? 0.01 : 0.03);
    const speech = lv > Math.max(this.floor + 10, -72);
    this.lv = Math.max(this.lv, lv);
    if (++this.n % 5 === 0) { this.onLevel(Math.round(this.lv), !!this.cur); this.lv = -100; }
    const copy = Buffer.from(f), c = this.cur;
    if (!c) {
      this.pre.push(copy); if (this.pre.length > 12) this.pre.shift();
      this.run = speech ? (this.run || 0) + 1 : 0;
      if (this.run >= 3) { this.cur = { frames: this.pre.splice(0), voiced: this.run, quiet: 0 }; this.run = 0; }
      return;
    }
    c.frames.push(copy);
    if (speech) { c.voiced++; c.quiet = 0; } else c.quiet++;
    const sec = c.frames.length * 0.03, q = c.quiet * 0.03;
    if (q >= 0.55 || (sec > 4 && q >= 0.2) || sec > 9) this.flush();
  }
  flush() {
    const c = this.cur; this.cur = null; this.pre = [];
    if (!c || c.voiced < 10) return;       // стук чи клац, а не слово
    const pcm = Buffer.concat(c.frames);
    // тихий канал підсилюємо, щоб мова була на звичній гучності
    let peak = 1; for (let i = 0; i < pcm.length; i += 2) peak = Math.max(peak, Math.abs(pcm.readInt16LE(i)));
    const g = Math.min(300, 0.7 * 32768 / peak);
    for (let i = 0; i < pcm.length; i += 2) pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(pcm.readInt16LE(i) * g))), i);
    this.onPhrase(pcm);
  }
}

function wav(pcm) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
// те, що Whisper «чує» в тиші й музиці
const GHOST = /^(?:\[.*\]|\(.*\)|\*.*\*|♪.*|дякую(?: вам)? за (?:перегляд|увагу).*|субтитр.*|продовження (?:в|у) наступ.*|до зустрічі.*|редактор субтитр.*|спасибо за просмотр.*|продолжение следует.*)$/i;

const ERR = {
  'no-permission': 'macOS не дозволяє слухати звук. Системні параметри → Приватність і безпека → Мікрофон → увімкніть Світильник і перезапустіть його',
  'no-device': 'Вибраний звуковий вхід не підключено. Перевірте кабель до пульта',
  'no-channel': 'На цьому вході немає такого каналу', 'device-lost': 'Звуковий вхід від’єднано. Перевірте кабель до пульта',
  'start-failed': 'Не вдалося відкрити звуковий вхід', 'no-engine': 'На цьому комп’ютері немає програми розпізнавання (whisper.cpp)',
  'no-model': 'Спершу завантажте модель розпізнавання', 'engine-failed': 'Розпізнавання не запустилося', 'mac-only': 'На цій системі слухання не працює', 'no-input': 'Не вдалося відкрити звуковий вхід. Перевірте, чи підключено пристрій і чи дозволено мікрофон: Параметри Windows → Конфіденційність → Мікрофон'
};
const fail = code => Object.assign(new Error(ERR[code] || code), { code });

module.exports = ({ dataDir, appDir, resourcesDir, log, send }) => {
  const find = list => list.find(p => { try { return p && fs.statSync(p).isFile(); } catch { return false; } }) || null;
  const win = process.platform === 'win32';
  const tapPath = () => process.env.SV_AUDIOTAP || find(win
    ? [path.join(resourcesDir, 'speech', 'audiotap.exe'), path.join(appDir, 'build', 'native', 'win', 'audiotap.exe')]
    : [path.join(resourcesDir, 'speech', 'audiotap'), path.join(appDir, 'build', 'native', 'audiotap')]);
  const enginePath = () => find(process.platform === 'win32'
    ? [path.join(resourcesDir, 'speech', 'whisper-server.exe'), path.join(appDir, 'build', 'native', 'win', 'whisper-server.exe')]
    : [path.join(resourcesDir, 'speech', 'whisper-server'), '/opt/homebrew/bin/whisper-server', '/usr/local/bin/whisper-server']);
  // на Windows розпізнає сам процесор, тому за замовчуванням швидка модель
  const slow = win || !!process.env.SV_SPEECH_WEB;
  // звук дає вікно пульта: помічника немає або він не бачить жодного входу (вирішує info)
  let useWeb = !!process.env.SV_SPEECH_WEB || (win && !tapPath());
  const web = () => useWeb;
  let model = slow ? 'fast' : 'exact';
  const okModel = (id, p) => { try { return fs.statSync(p).size === MODELS[id].size; } catch { return false; } };
  const modelPath = (id = model) => process.env.SV_SPEECH_MODEL || [path.join(resourcesDir, 'speech', MODELS[id].file), path.join(appDir, 'build', 'native', 'win', MODELS[id].file)].find(p => okModel(id, p)) || path.join(dataDir(), 'speech', MODELS[id].file);
  const hasModel = (id = model) => process.env.SV_SPEECH_MODEL ? fs.existsSync(process.env.SV_SPEECH_MODEL) : okModel(id, modelPath(id));

  let tap = null, engine = null, port = 0, state = 'off', gen = 0, queue = [], busy = false, dl = null, lastError = '', ph = null;
  const setState = (s, error = '') => { state = s; lastError = error; send({ type: 'state', state, error }); };

  const devices = () => new Promise(res => {
    const p = tapPath(); if (!p) return res([]);
    execFile(p, ['list'], { timeout: 5000, windowsHide: true, encoding: 'utf8' }, (e, out) => { try { res(JSON.parse(out)); } catch { if (e) log('audiotap list', e.message); res([]); } });
  });
  const info = async () => {
    const devs = process.env.SV_SPEECH_WEB ? [] : await devices();
    if (win && !process.env.SV_SPEECH_WEB && state === 'off') useWeb = !devs.length;
    return {
    supported: web() || !!tapPath(), web: web(), engine: !!enginePath(), defaultModel: slow ? 'fast' : 'exact',
    models: Object.fromEntries(Object.keys(MODELS).map(id => [id, { ok: hasModel(id), mb: Math.round(MODELS[id].size / 1e6) }])),
    downloading: dl ? dl.id : '', state, error: lastError, devices: web() ? [] : devs
  }; };

  const freePort = () => new Promise((res, rej) => { const s = net.createServer(); s.on('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
  // після аварійного завершення програми whisper-server міг лишитися в пам'яті — прибираємо саме його, за записаним номером
  const pidFile = () => path.join(dataDir(), 'speech', 'engine.pid');
  const killStale = () => new Promise(res => {
    let pid = 0; try { pid = +fs.readFileSync(pidFile(), 'utf8'); } catch {}
    if (!(pid > 1)) return res();
    const [cmd, args] = process.platform === 'win32' ? ['tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH']] : ['ps', ['-p', String(pid), '-o', 'command=']];
    execFile(cmd, args, { windowsHide: true }, (e, out) => { if (!e && out.includes('whisper-server')) { try { process.kill(pid); } catch {} } try { fs.unlinkSync(pidFile()); } catch {} res(); });
  });
  async function startEngine(my) {
    if (engine) return;
    await killStale();
    port = await freePort();
    // на процесорі: половина потоків (решта — показу), і вікно уваги під фрази до 10 с замість 30 — утричі швидше
    const n = os.cpus().length, cpu = slow ? ['-t', String(n >= 8 ? Math.min(8, n >> 1) : Math.max(2, n - 1)), '-ac', '512'] : [];
    if (my !== gen) return;
    const p = engine = spawn(enginePath(), ['-m', modelPath(), '-l', 'uk', '--host', '127.0.0.1', '--port', String(port), '-sns', ...cpu], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true, cwd: path.dirname(enginePath()) });
    if (slow) try { os.setPriority(p.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
    try { fs.mkdirSync(path.dirname(pidFile()), { recursive: true }); fs.writeFileSync(pidFile(), String(p.pid)); } catch (e) { log('engine.pid', e.message); }
    let tail = ''; p.stderr.on('data', d => { tail = (tail + d).slice(-1500); });
    p.on('error', e => log('whisper', e));
    p.on('exit', code => { if (engine !== p) return; engine = null; log('whisper завершився', code, tail); if (state !== 'off') { stop(); setState('off', ERR['engine-failed']); } });
    for (let i = 0; i < 120; i++) {
      if (engine !== p || my !== gen) return;
      try { await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1000) }); return; } catch {}
      await new Promise(r => setTimeout(r, 250));
    }
    throw fail('engine-failed');
  }

  async function pump() {
    if (busy) return; busy = true;
    try {
      while (queue.length && engine) {
        const my = gen, pcm = queue.shift(), form = new FormData();
        form.append('file', new Blob([wav(pcm)]), 'a.wav'); form.append('response_format', 'json'); form.append('temperature', '0'); form.append('language', 'uk');
        const t0 = Date.now();
        try {
          const r = await fetch(`http://127.0.0.1:${port}/inference`, { method: 'POST', body: form, signal: AbortSignal.timeout(30000) });
          const text = String((await r.json()).text || '').replace(/\s+/g, ' ').trim();
          if (my === gen) send({ type: 'timing', sec: pcm.length / 2 / RATE, took: (Date.now() - t0) / 1000, waiting: queue.length });
          if (my === gen && text && !GHOST.test(text)) send({ type: 'text', text });
        } catch (e) { if (my === gen) log('розпізнавання', e.message); }
      }
    } finally { busy = false; }
  }

  async function start({ uid, channel, model: want }) {
    stop();
    model = MODELS[want] ? want : slow ? 'fast' : 'exact';
    const my = ++gen;
    try {
      if (!web() && !tapPath()) throw fail('mac-only');
      if (!enginePath()) throw fail('no-engine');
      if (!hasModel()) throw fail('no-model');
      setState('starting');
      await startEngine(my);
      if (my !== gen) return;
      ph = new Phrases(pcm => { queue.push(pcm); if (queue.length > 4) queue.shift(); pump(); }, (level, speech) => send({ type: 'level', level, speech }));
      if (web()) { send({ type: 'capture', gen: my }); return; }   // далі звук надсилає вікно пульта
      const p = tap = spawn(tapPath(), [String(uid), String(Math.max(1, channel | 0))], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
      p.stdin.on('error', () => {});
      let err = ''; p.stderr.on('data', d => { err = (err + d).slice(-300); });
      p.stdout.on('data', d => { if (tap !== p) return; if (state !== 'on') setState('on'); ph.feed(d); });
      p.on('error', e => log('audiotap', e));
      p.on('exit', code => { if (tap !== p) return; tap = null; log('audiotap завершився', code, err.trim()); stop(); const c = err.trim().split(' ')[0]; setState('off', (win && c === 'no-permission' ? ERR['no-input'] : ERR[c]) || ERR['start-failed']); });
    } catch (e) { if (my !== gen) return; log('слухання', e.message); stop(); setState('off', e.code ? e.message : ERR['engine-failed']); }
  }
  function stop() {
    gen++; queue = []; ph = null;
    const t = tap, e = engine; tap = engine = null;
    if (t) { try { t.stdin.end(); t.kill(); } catch {} }
    if (e) { try { e.kill(); } catch {} try { fs.unlinkSync(pidFile()); } catch {} }
    if (state !== 'off') setState('off');
  }

  // звук із вікна пульта; my — номер запуску, щоб хвіст старого потоку не потрапив у новий
  function pcm(my, bytes) { if (!web() || my !== gen || !ph) return; if (state !== 'on') setState('on'); ph.feed(Buffer.from(bytes)); }
  function captureFailed(my, msg) { if (my !== gen) return; log('захоплення звуку', msg); stop(); setState('off', ERR['no-input']); }

  // Завантажуємо у тимчасовий файл і звіряємо контрольну суму — недокачана модель не потрапить у роботу
  async function download(id) {
    const MODEL = MODELS[id]; if (dl || !MODEL) return;
    const ac = new AbortController(); dl = { ac, id }; const dst = path.join(dataDir(), 'speech', MODEL.file), tmp = dst + '.part';
    let fd = null;
    try {
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      const r = await fetch(HF + MODEL.file, { signal: ac.signal }); if (!r.ok) throw new Error('HTTP ' + r.status);
      fd = await fs.promises.open(tmp, 'w');
      const hash = crypto.createHash('sha256'); let got = 0, last = 0;
      for await (const c of r.body) { await fd.write(c); hash.update(c); got += c.length; if (Date.now() - last > 400) { last = Date.now(); send({ type: 'progress', pct: Math.floor(got / MODEL.size * 100) }); } }
      await fd.close(); fd = null;
      if (hash.digest('hex') !== MODEL.sha256) throw new Error('контрольна сума не збігається');
      fs.renameSync(tmp, dst);
      dl = null; send({ type: 'progress', done: true });
    } catch (e) {
      if (fd) await fd.close().catch(() => {});
      try { fs.unlinkSync(tmp); } catch {}
      dl = null; const cancelled = ac.signal.aborted; if (!cancelled) log('модель', e.message);
      send({ type: 'progress', done: true, error: cancelled ? '' : 'Не вдалося завантажити модель. Перевірте інтернет і місце на диску' });
    }
  }
  const cancelDownload = () => { if (dl) dl.ac.abort(); };
  return { info, start, stop, pcm, captureFailed, download, cancelDownload };
};
module.exports.Phrases = Phrases;
