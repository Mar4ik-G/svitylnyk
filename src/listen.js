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

function lsSettings() { return data.settings.listen || (data.settings.listen = { uid: '', channel: 1 }); }
function renderListen() {
  const I = listen.info, S = lsSettings(), on = listen.state !== 'off';
  $('btnListen').className = 'listen ' + listen.state;
  $('btnListen').querySelector('.lbl').textContent = listen.state === 'on' ? 'Слухаю' : listen.state === 'starting' ? 'Запускаю…' : 'Слухати';
  if (!I) return;
  const devs = I.devices || [];
  if (!devs.some(d => d.uid === S.uid) && !on) { const d = devs.find(x => x.channels > 2) || devs[0]; if (d && !S.uid) S.uid = d.uid; }
  const dev = devs.find(d => d.uid === S.uid);
  $('lsDevice').innerHTML = devs.map(d => `<option value="${esc(d.uid)}">${esc(d.name)}${d.channels > 1 ? ` (${d.channels} кан.)` : ''}</option>`).join('') + (dev || !S.uid ? '' : `<option value="${esc(S.uid)}">Вибраний раніше (не підключено)</option>`);
  $('lsDevice').value = S.uid;
  const n = Math.max(dev ? dev.channels : 0, dev ? 0 : S.channel);
  if (dev && S.channel > n) S.channel = 1;
  $('lsChannel').innerHTML = Array.from({ length: n }, (_, i) => `<option value="${i + 1}">Канал ${i + 1}</option>`).join('');
  $('lsChannel').value = String(S.channel);
  const need = !I.supported ? 'Слухання поки працює лише на Mac.' : !I.engine ? 'Немає програми розпізнавання whisper.cpp. Встановіть її в Терміналі: brew install whisper-cpp' : !I.model ? `Потрібна модель розпізнавання (${I.modelMb} МБ, один раз). Далі інтернет не потрібен.` : '';
  $('lsSetup').classList.toggle('hidden', !need); $('lsSetupText').textContent = need;
  $('lsDownload').classList.toggle('hidden', !I.supported || !I.engine || I.model);
  $('lsDownload').textContent = I.downloading ? `Завантажую… ${listen.pct || 0}% — скасувати` : 'Завантажити модель';
  $('lsToggle').textContent = on ? 'Зупинити' : 'Почати слухати'; $('lsToggle').disabled = !!need && !on;
  $('lsState').textContent = listen.error || (listen.state === 'on' ? '' : listen.state === 'starting' ? 'Готую розпізнавання…' : '');
  $('lsState').classList.toggle('err', !!listen.error);
  if (listen.state !== 'on') $('lsLevel').style.width = '0';
}
async function lsRefresh() { listen.info = await api.speech('info'); listen.state = listen.info.state; renderListen(); }
async function lsStart() { const S = lsSettings(); listen.error = ''; listen.ctx = null; listen.tail = ''; listen.text = []; save(); lsQuote('').catch(() => {}); await api.speech('start', { uid: S.uid, channel: S.channel }); }

function bindListen() {
  const pop = $('listenPop');
  $('btnListen').onclick = guard(async e => { e.stopPropagation(); const show = pop.classList.contains('hidden'); $('tvPop').classList.add('hidden'); pop.classList.toggle('hidden', !show); if (show) await lsRefresh(); });
  document.addEventListener('click', e => { if (!pop.contains(e.target) && !$('btnListen').contains(e.target)) pop.classList.add('hidden'); });
  $('lsToggle').onclick = guard(() => listen.state === 'off' ? lsStart() : api.speech('stop'));
  const change = guard(async () => { const S = lsSettings(), was = listen.state !== 'off'; S.uid = $('lsDevice').value; S.channel = +$('lsChannel').value || 1; save(); renderListen(); if (was) await lsStart(); });
  $('lsDevice').onchange = change; $('lsChannel').onchange = change;
  $('lsDownload').onclick = guard(async () => { if (listen.info.downloading) return api.speech('cancelDownload'); listen.error = ''; listen.pct = 0; listen.info.downloading = true; renderListen(); await api.speech('download'); });
  api.onSpeech(guard(async m => {
    if (m.type === 'level') { const el = $('lsLevel'); el.style.width = Math.max(0, Math.min(100, (m.level + 80) * 1.6)) + '%'; el.classList.toggle('speech', m.speech); $('btnListen').classList.toggle('speech', m.speech); }
    else if (m.type === 'text') await lsHeard(m.text);
    else if (m.type === 'state') { listen.state = m.state; if (m.error) { listen.error = m.error; toast(m.error, { err: true, ms: 8000 }); } renderListen(); renderHeard(); }
    else if (m.type === 'progress') { if (m.done) { if (m.error) listen.error = m.error; await lsRefresh(); } else { listen.pct = m.pct; renderListen(); } }
  }));
  setInterval(() => { if (listen.items.length) { const n = listen.items.length; if (listen.items.some(x => Date.now() - x.at >= LS_KEEP_MS)) renderHeard(); } }, 30000);
  lsRefresh().catch(reportError);
}
