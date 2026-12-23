// Слухання проповідника: звук → фрази → текст. Усе працює на цьому комп'ютері, звук нікуди не надсилається й не зберігається.
//   native/audiotap (macOS) дає один канал 16 кГц; тут ділимо його на фрази за паузами;
//   whisper-server (whisper.cpp) на 127.0.0.1 перетворює фразу на текст.
const { spawn, execFile } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const path = require('path');

const MODEL = {
  file: 'ggml-large-v3-turbo-q5_0.bin', size: 574041195,
  sha256: '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2',
  url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin'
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
  'no-model': 'Спершу завантажте модель розпізнавання', 'engine-failed': 'Розпізнавання не запустилося', 'mac-only': 'Слухання поки працює лише на Mac'
};
const fail = code => Object.assign(new Error(ERR[code] || code), { code });

module.exports = ({ dataDir, appDir, resourcesDir, log, send }) => {
  const find = list => list.find(p => { try { return p && fs.statSync(p).isFile(); } catch { return false; } }) || null;
  const tapPath = () => process.env.SV_AUDIOTAP || find([path.join(resourcesDir, 'speech', 'audiotap'), path.join(appDir, 'build', 'native', 'audiotap')]);
  const enginePath = () => find([path.join(resourcesDir, 'speech', 'whisper-server'), '/opt/homebrew/bin/whisper-server', '/usr/local/bin/whisper-server']);
  const modelPath = () => process.env.SV_SPEECH_MODEL || path.join(dataDir(), 'speech', MODEL.file);
  const hasModel = () => { try { return fs.statSync(modelPath()).size === MODEL.size; } catch { return false; } };

  let tap = null, engine = null, port = 0, state = 'off', gen = 0, queue = [], busy = false, dl = null, lastError = '';
  const setState = (s, error = '') => { state = s; lastError = error; send({ type: 'state', state, error }); };

  const devices = () => new Promise(res => {
    const p = tapPath(); if (!p) return res([]);
    execFile(p, ['list'], { timeout: 5000 }, (e, out) => { try { res(JSON.parse(out)); } catch { if (e) log('audiotap list', e.message); res([]); } });
  });
  const info = async () => ({
    supported: process.platform === 'darwin' && !!tapPath(), engine: !!enginePath(), model: hasModel(), modelMb: Math.round(MODEL.size / 1e6),
    downloading: !!dl, state, error: lastError, devices: await devices()
  });

  const freePort = () => new Promise((res, rej) => { const s = net.createServer(); s.on('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
  // після аварійного завершення програми whisper-server міг лишитися в пам'яті — прибираємо саме його, за записаним номером
  const pidFile = () => path.join(dataDir(), 'speech', 'engine.pid');
  const killStale = () => new Promise(res => {
    let pid = 0; try { pid = +fs.readFileSync(pidFile(), 'utf8'); } catch {}
    if (!(pid > 1)) return res();
    execFile('ps', ['-p', String(pid), '-o', 'command='], (e, out) => { if (!e && out.includes('whisper-server') && out.includes(modelPath())) { try { process.kill(pid); } catch {} } try { fs.unlinkSync(pidFile()); } catch {} res(); });
  });
  async function startEngine(my) {
    if (engine) return;
    await killStale();
    port = await freePort();
    if (my !== gen) return;
    const p = engine = spawn(enginePath(), ['-m', modelPath(), '-l', 'uk', '--host', '127.0.0.1', '--port', String(port), '-sns'], { stdio: ['ignore', 'ignore', 'pipe'] });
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
        try {
          const r = await fetch(`http://127.0.0.1:${port}/inference`, { method: 'POST', body: form, signal: AbortSignal.timeout(30000) });
          const text = String((await r.json()).text || '').replace(/\s+/g, ' ').trim();
          if (my === gen && text && !GHOST.test(text)) send({ type: 'text', text });
        } catch (e) { if (my === gen) log('розпізнавання', e.message); }
      }
    } finally { busy = false; }
  }

  async function start({ uid, channel }) {
    stop();
    const my = ++gen;
    try {
      if (process.platform !== 'darwin' || !tapPath()) throw fail('mac-only');
      if (!enginePath()) throw fail('no-engine');
      if (!hasModel()) throw fail('no-model');
      setState('starting');
      await startEngine(my);
      if (my !== gen) return;
      const ph = new Phrases(pcm => { queue.push(pcm); if (queue.length > 4) queue.shift(); pump(); }, (level, speech) => send({ type: 'level', level, speech }));
      const p = tap = spawn(tapPath(), [String(uid), String(Math.max(1, channel | 0))], { stdio: ['pipe', 'pipe', 'pipe'] });
      p.stdin.on('error', () => {});
      let err = ''; p.stderr.on('data', d => { err = (err + d).slice(-300); });
      p.stdout.on('data', d => { if (tap !== p) return; if (state !== 'on') setState('on'); ph.feed(d); });
      p.on('error', e => log('audiotap', e));
      p.on('exit', code => { if (tap !== p) return; ph.flush(); tap = null; log('audiotap завершився', code, err.trim()); stop(); setState('off', ERR[err.trim()] || ERR['start-failed']); });
    } catch (e) { if (my !== gen) return; log('слухання', e.message); stop(); setState('off', e.code ? e.message : ERR['engine-failed']); }
  }
  function stop() {
    gen++; queue = [];
    const t = tap, e = engine; tap = engine = null;
    if (t) { try { t.stdin.end(); t.kill(); } catch {} }
    if (e) { try { e.kill(); } catch {} try { fs.unlinkSync(pidFile()); } catch {} }
    if (state !== 'off') setState('off');
  }

  // Завантажуємо у тимчасовий файл і звіряємо контрольну суму — недокачана модель не потрапить у роботу
  async function download() {
    if (dl) return;
    const ac = dl = new AbortController(), dst = path.join(dataDir(), 'speech', MODEL.file), tmp = dst + '.part';
    let fd = null;
    try {
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      const r = await fetch(MODEL.url, { signal: ac.signal }); if (!r.ok) throw new Error('HTTP ' + r.status);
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
  const cancelDownload = () => { if (dl) dl.abort(); };
  return { info, start, stop, download, cancelDownload };
};
module.exports.Phrases = Phrases;
