// Слухання проповідника: кнопка вгорі, налаштування й смужка з підказками над слайдами.
// Використовує функції control.js (data, save, getBible, loadItem, goLive…), тому викликається після його старту.
const LS_MAX = 5, LS_KEEP_MS = 10 * 60000;
const listen = { state: 'off', info: null, ctx: null, items: [], worker: null, sent: new Set(), seq: 0, text: [], tail: '' };

function lsQuote(text, before = '') {
  return new Promise(async res => {
    try {
      if (!listen.worker) {
        listen.worker = new Worker('quoteworker.js'); listen.wait = new Map();
        listen.worker.onmessage = e => { const f = listen.wait.get(e.data.id); listen.wait.delete(e.data.id); if (f) f(e.data.hits); };
        listen.worker.onerror = e => { reportError(e.message || 'quoteworker'); for (const f of listen.wait.values()) f([]); listen.wait.clear(); };
      }
      for (const b of await searchBibles()) if (!listen.sent.has(b.id)) { listen.sent.add(b.id); listen.worker.postMessage({ add: b }); }
      const id = ++listen.seq; listen.wait.set(id, res); listen.worker.postMessage({ id, text, before });
    } catch (e) { reportError(e); res([]); }
  });
}

// { book, ch, v1, v2 } у нумерації перекладу для показу → підказка, або null, якщо такого місця немає
async function lsAdd(r, how, unsure = false) {
  const bible = await getBible(data.settings.bibleId), book = bible.books[r.book], ch = book && book.chapters[r.ch - 1];
  if (!ch || (r.v1 && r.v1 > ch.length)) return null;
  const v1 = r.v1 || null, v2 = v1 ? Math.min(Math.max(r.v2 || v1, v1), ch.length) : null;
  const same = x => x.bibleId === data.settings.bibleId && x.book === r.book && x.ch === r.ch;
  // той самий вірш процитували після того, як назвали, — лишаємо ширше місце
  const wide = how === 'quote' && listen.items.find(x => same(x) && x.v1 && x.v1 <= v1 && x.v2 >= v2);
  const item = wide || { id: uid(), bibleId: data.settings.bibleId, book: r.book, ch: r.ch, v1, v2, how, ref: `${book.name} ${r.ch}${v1 ? ':' + v1 + (v2 > v1 ? '–' + v2 : '') : ''}`, text: v1 ? ch.slice(v1 - 1, v2).filter(t => !noVerse(t)).join(' ') : 'Назвали лише розділ — вірш ще не прозвучав' };
  item.at = Date.now(); item.unsure = unsure;
  // уточнили вірш — сам розділ уже не потрібен
  listen.items = [item, ...listen.items.filter(x => x !== item && !(same(x) && (!x.v1 || (x.v1 === v1 && x.v2 === v2))))];
  // зайве прибираємо з кінця, спершу здогадки: назване місце важливіше
  while (listen.items.length > LS_MAX) { let k = listen.items.length - 1; for (let i = k; i > 0; i--) if (listen.items[i].how === 'quote') { k = i; break; } listen.items.splice(k, 1); }
  renderHeard();
  return item;
}
async function lsHeard(text) {
  listen.text = [...listen.text, text].slice(-4);
  $('lsText').textContent = listen.text.join(' ');
  renderHeard();
  const r = SpeechRef.detect(text, listen.ctx); listen.ctx = r.ctx;
  for (const x of r.refs) await lsAdd({ book: x.book, ch: x.chapter, v1: x.v1, v2: x.v2 }, 'ref');
  const before = listen.tail; listen.tail = (before + ' ' + text).split(' ').slice(-20).join(' ');
  // найімовірніше — останнім, щоб опинилось угорі
  const hits = await lsQuote(text, before);
  // почули більше слів — непевні здогадки за початком фрази вже не потрібні
  if (hits.length) listen.items = listen.items.filter(x => !(x.unsure && Date.now() - x.at < 20000));
  for (const h of hits.reverse()) await lsAdd({ book: h.b, ch: toDisplayCh(h.b, h.c), v1: h.v + 1 }, 'quote', hits.length > 1);
}
async function lsOpen(x) {
  await loadItem({ type: 'bible', bibleId: x.bibleId, book: x.book, ch: x.ch }, { sel: (x.v1 || 1) - 1, selEnd: (x.v2 || x.v1 || 1) - 1 });
}
function renderHeard() {
  listen.items = listen.items.filter(x => Date.now() - x.at < LS_KEEP_MS);
  const box = $('heard');
  const on = listen.state === 'on';
  box.classList.toggle('hidden', !listen.items.length && !on);
  box.innerHTML = on ? `<div class="hd-live">${listen.text.length ? 'Чую: ' + esc(listen.text.slice(-2).join(' ').slice(-160)) : 'Слухаю — підказки з’являться тут'}</div>` : '';
  listen.items.forEach((x, i) => {
    const el = document.createElement('div'); el.className = 'hd-item' + (i ? '' : ' first');
    el.title = 'Клік — відкрити у перегляді. На екран — кнопкою або Enter';
    el.innerHTML = `<div class="hd-body"><b>${esc(x.ref)}</b><span class="hd-how">${x.how === 'ref' ? 'назвали' : 'можливо, це'}</span><span class="hd-text">${esc(x.text)}</span></div>`;
    if (x.v1) { const b = document.createElement('button'); b.className = i ? '' : 'primary'; b.textContent = 'На екран'; b.onclick = guard(async e => { e.stopPropagation(); await lsOpen(x); goLive(sel, selEnd); }); el.appendChild(b); }
    const c = document.createElement('button'); c.className = 'icon-btn'; c.title = 'Прибрати підказку'; c.innerHTML = icon('x');
    c.onclick = e => { e.stopPropagation(); listen.items = listen.items.filter(y => y !== x); renderHeard(); };
    el.appendChild(c);
    el.onclick = guard(() => lsOpen(x));
    box.appendChild(el);
  });
}

// ---------- Звук із вікна (Windows) ----------
async function lsWebDevices() {
  const all = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId !== 'default' && d.deviceId !== 'communications');
  return all.map((d, i) => { let n = 2; try { n = (d.getCapabilities().channelCount || {}).max || 2; } catch {} return { uid: d.deviceId, name: d.label || 'Вхід ' + (i + 1), channels: n }; });
}
let lsCap = null;
function lsStopCapture() { const c = lsCap; lsCap = null; if (c) { c.stream.getTracks().forEach(t => t.stop()); c.ctx.close().catch(() => {}); } }
async function lsCapture(gen) {
  lsStopCapture();
  const S = lsSettings(); let stream = null, ctx = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: S.uid ? { exact: S.uid } : undefined, channelCount: { ideal: Math.max(2, S.channel) }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    ctx = new AudioContext({ sampleRate: 16000 }); await ctx.audioWorklet.addModule('tapworklet.js');
    const src = ctx.createMediaStreamSource(stream), n = stream.getAudioTracks()[0].getSettings().channelCount || 1;
    const node = new AudioWorkletNode(ctx, 'tap', { numberOfOutputs: 0, channelCount: n, channelCountMode: 'explicit', channelInterpretation: 'discrete', processorOptions: { channel: Math.min(S.channel, n) } });
    node.port.onmessage = e => api.speechPcm(gen, new Uint8Array(e.data));
    src.connect(node); await ctx.resume();
    stream.getAudioTracks()[0].onended = () => { if (lsCap && lsCap.ctx === ctx) { lsStopCapture(); api.speechCaptureFailed(gen, 'пристрій від’єднано'); } };
    lsCap = { stream, ctx, node };
  } catch (e) { if (stream) stream.getTracks().forEach(t => t.stop()); if (ctx) ctx.close().catch(() => {}); api.speechCaptureFailed(gen, (e.name || '') + ' ' + (e.message || e)); }
}

function lsSettings() { return data.settings.listen || (data.settings.listen = { uid: '', channel: 1 }); }
function renderListen() {
  const I = listen.info, S = lsSettings(), on = listen.state !== 'off';
  $('btnListen').className = 'listen ' + listen.state;
  $('btnListen').querySelector('.lbl').textContent = listen.state === 'on' ? 'Слухаю' : listen.state === 'starting' ? 'Запускаю…' : 'Слухати';
  if (!I) return;
  const devs = I.devices || [];
  // той самий вхід вікно пульта й помічник називають по-різному — після зміни способу вибираємо заново
  const src = I.web ? 'web' : 'tap'; if (S.uid && (S.src || (devs.some(d => d.uid === S.uid) ? src : I.defaultModel === 'fast' ? 'web' : 'tap')) !== src) { S.uid = ''; S.channel = 1; } S.src = src;
  if (!devs.some(d => d.uid === S.uid) && !on) { const d = devs.find(x => x.channels > 2) || devs[0]; if (d && !S.uid) S.uid = d.uid; }
  const dev = devs.find(d => d.uid === S.uid);
  $('lsDevice').innerHTML = devs.map(d => `<option value="${esc(d.uid)}">${esc(d.name)}${d.channels > 1 ? ` (${d.channels} кан.)` : ''}</option>`).join('') + (dev || !S.uid ? '' : `<option value="${esc(S.uid)}">Вибраний раніше (не підключено)</option>`);
  $('lsDevice').value = S.uid;
  const n = Math.max(dev ? dev.channels : 0, dev ? 0 : S.channel);
  if (dev && S.channel > n) S.channel = I.web ? 0 : 1;
  if (!I.web && !S.channel) S.channel = 1;
  $('lsChannel').innerHTML = (I.web ? '<option value="0">Усі канали разом</option>' : '') + Array.from({ length: n }, (_, i) => `<option value="${i + 1}">Канал ${i + 1}${I.web && n === 2 ? (i ? ' (правий)' : ' (лівий)') : ''}</option>`).join('');
  $('lsChannel').value = String(S.channel);
  const mid = S.model || I.defaultModel, M = I.models[mid];
  $('lsModel').innerHTML = [['fast', 'Швидка'], ['exact', 'Точна']].map(([id, t]) => `<option value="${id}">${t} (${I.models[id].mb} МБ)${I.models[id].ok ? '' : ' — треба завантажити'}</option>`).join('');
  $('lsModel').value = mid;
  const need = !I.supported ? 'На цій системі слухання не працює.' : !I.engine ? (I.web ? 'У цій збірці немає програми розпізнавання (папка resources\\speech).' : 'Немає програми розпізнавання whisper.cpp. Встановіть її в Терміналі: brew install whisper-cpp') : !M.ok ? `Потрібна модель розпізнавання (${M.mb} МБ, один раз). Далі інтернет не потрібен.` : '';
  $('lsSetup').classList.toggle('hidden', !need); $('lsSetupText').textContent = need;
  $('lsDownload').classList.toggle('hidden', !I.supported || !I.engine || M.ok);
  $('lsDownload').textContent = I.downloading ? `Завантажую… ${listen.pct || 0}% — скасувати` : 'Завантажити модель';
  $('lsToggle').textContent = on ? 'Зупинити' : 'Почати слухати'; $('lsToggle').disabled = !!need && !on;
  $('lsState').textContent = listen.error || (listen.state === 'on' ? '' : listen.state === 'starting' ? 'Готую розпізнавання…' : '');
  $('lsState').classList.toggle('err', !!listen.error);
  if (listen.state !== 'on') { $('lsLevel').style.width = '0'; $('lsTiming').textContent = ''; }
}
async function lsRefresh() { listen.info = await api.speech('info'); if (listen.info.web) listen.info.devices = await lsWebDevices(); listen.state = listen.info.state; renderListen(); }
async function lsStart() { const S = lsSettings(); listen.error = ''; listen.ctx = null; listen.tail = ''; listen.text = []; save(); lsQuote('').catch(() => {}); await api.speech('start', { uid: S.uid, channel: S.channel, model: S.model || '' }); }

function bindListen() {
  const pop = $('listenPop');
  $('btnListen').onclick = guard(async e => { e.stopPropagation(); const show = pop.classList.contains('hidden'); $('tvPop').classList.add('hidden'); pop.classList.toggle('hidden', !show); if (show) await lsRefresh(); });
  document.addEventListener('click', e => { if (!pop.contains(e.target) && !$('btnListen').contains(e.target)) pop.classList.add('hidden'); });
  $('lsToggle').onclick = guard(() => listen.state === 'off' ? lsStart() : api.speech('stop'));
  const change = guard(async () => { const S = lsSettings(), was = listen.state !== 'off'; S.uid = $('lsDevice').value; S.channel = +$('lsChannel').value || 0; S.model = $('lsModel').value; listen.slow = 0; save(); renderListen(); if (was) { if (listen.info.models[S.model].ok) await lsStart(); else await api.speech('stop'); } });
  $('lsDevice').onchange = change; $('lsChannel').onchange = change; $('lsModel').onchange = change;
  $('lsDownload').onclick = guard(async () => { if (listen.info.downloading) return api.speech('cancelDownload'); listen.error = ''; listen.pct = 0; listen.info.downloading = $('lsModel').value; renderListen(); await api.speech('download', $('lsModel').value); });
  api.onSpeech(guard(async m => {
    if (m.type === 'level') { const el = $('lsLevel'); el.style.width = Math.max(0, Math.min(100, (m.level + 80) * 1.6)) + '%'; el.classList.toggle('speech', m.speech); $('btnListen').classList.toggle('speech', m.speech); }
    else if (m.type === 'capture') await lsCapture(m.gen);
    else if (m.type === 'timing') {
      listen.slow = m.waiting || m.took > m.sec + 1 ? (listen.slow || 0) + 1 : 0;
      const el = $('lsTiming'), late = listen.slow >= 3; el.classList.toggle('err', late);
      el.textContent = `Розпізнавання: ${m.took.toFixed(1)} с на фразу ${m.sec.toFixed(1)} с` + (late ? '. Комп’ютер не встигає' + ($('lsModel').value === 'exact' ? ' — виберіть швидку модель' : ', підказки запізнюються') : '');
    }
    else if (m.type === 'text') await lsHeard(m.text);
    else if (m.type === 'state') { listen.state = m.state; if (m.state === 'off') lsStopCapture(); if (m.error) { listen.error = m.error; toast(m.error, { err: true, ms: 8000 }); } renderListen(); renderHeard(); }
    else if (m.type === 'progress') { if (m.done) { if (m.error) listen.error = m.error; await lsRefresh(); } else { listen.pct = m.pct; renderListen(); } }
  }));
  setInterval(() => { if (listen.items.length) { const n = listen.items.length; if (listen.items.some(x => Date.now() - x.at >= LS_KEEP_MS)) renderHeard(); } }, 30000);
  lsRefresh().catch(reportError);
}
