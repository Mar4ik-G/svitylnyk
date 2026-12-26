// Керування з телефону: телефон надсилає команди, а виконують їх ті самі функції, що й кнопки пульта. Телефон нічого не редагує.
import { app, hashStr, itemKey, mode, style, textTitle } from './state.js';
import { $, esc } from './util.js';
import { guard } from './errors.js';
import { save } from './saving.js';
import { toast } from './dialogs.js';
import { getBible } from './bible.js';
import { parseBibleQuery, runBibleSearch } from './bible-search.js';
import { buildSlides, loadItem } from './items.js';
import { goLive, toggleBlack, toggleHidden } from './live.js';
import { searchSongs } from './songs.js';
import { activePlan } from './plans.js';
import { liveVideo, videoCmd, videoSt } from './video.js';
import { liveSpecial, loopItems, startCountdown, startLoop, stopSpecial } from './special.js';
import { presUrl } from './pres.js';
import { nextShown, presList } from './pres-slides.js';
import { clickerStep } from './clicker.js';
import { musicFadeOut, musicNext, musicPlay, musicPlaying, musicSetVol, musicToggle, musicTrack } from './music.js';

// Телефон надсилає команди сюди, а пульт виконує їх тими самими функціями, що й кнопки.
// Телефон нічого не редагує: лише відкриває, показує, гортає.
const R_TYPES = ['song', 'bible', 'text', 'media', 'pres'];
export let remoteClients = [], remoteInfoCache = null;
const toPhoneUrl = json => json.split('svmedia://media/').join('/m/');
function randomPin() { const a = new Uint32Array(1); crypto.getRandomValues(a); return String(a[0] % 1000000).padStart(6, '0'); }
function randomSecret() { const a = new Uint8Array(16); crypto.getRandomValues(a); return [...a].map(x => x.toString(16).padStart(2, '0')).join(''); }
// «версія» списку слайдів: телефон за нею бачить, що на комп'ютері переставили, сховали чи додали слайди

function listRev(item) {
  if (!item) return '';
  if (item.type === 'pres') {
    const p = app.data.presentations.find(x => x.id === item.id); if (!p) return '';
    return hashStr([PresOrder.ensure(p).join(','), (p.skip || []).join(','), (p.inserts || []).map(x => [x.id, x.bibleId, x.book, x.ch, x.v1, x.v2, x.joined ? 1 : 0].join(':')).join(','), JSON.stringify(p.notes || {})].join('|'));
  }
  if (item.type === 'media') return mediaRev();
  if (item.type === 'song') { const so = app.data.songs.find(x => x.id === item.id); return so ? hashStr(so.title + '|' + so.text) : ''; }
  return '';
}
const mediaRev = () => hashStr(app.data.media.map(m => m.id + (m.loop ? 'L' : '')).join(','));
function remoteSlide(s) {
  const m = s.mediaId ? app.data.media.find(x => x.id === s.mediaId) : null;
  const u = s.uid || s.mediaId;
  const no = s.presId && s.page != null ? s.page + 1 : s.insId ? 0 : undefined;   // номер як на комп'ютері (0 — вірш, іконка книжки)
  return { l: s.label || '', t: (s.text || '').slice(0, 400), th: s.thumb || (m && m.thumb) || '', k: m ? m.kind : s.kind || '', miss: !!s.missing, skip: !!s.skip, ...(s.note ? { n: s.note } : {}), ...(u ? { u } : {}), ...(no != null ? { no } : {}) };
}
function remoteItemTitle(it) {
  if (!it) return '';
  if (it.type === 'song') { const s = app.data.songs.find(x => x.id === it.id); return s ? s.title : 'Пісня'; }
  if (it.type === 'pres') { const p = app.data.presentations.find(x => x.id === it.id); return p ? p.name : 'Презентація'; }
  if (it.type === 'text') return textTitle(it.text);
  if (it.type === 'media') return 'Медіа';
  return it.title || '';
}
export function remoteState() {
  const v = liveVideo(), vs = v && videoSt && videoSt.file === v.file ? videoSt : null;
  const plan = activePlan();
  const n = loopItems().length;
  return {
    live: { key: app.live.key, item: app.live.item, index: app.live.index, end: app.live.end, rev: listRev(app.live.item), label: app.live.label || '', ref: (app.live.slide && (app.live.slide.ref || app.live.slide.label)) || '', special: app.live.slide && (app.live.slide.countdown ? 'countdown' : app.live.slide.loop ? 'loop' : '') || '' },
    hidden: app.hidden, black: app.black,
    screen: { mode: mode(), slide: app.live.slide },
    video: v ? { playing: !!(vs && !vs.paused && !vs.ended), t: vs ? vs.t : 0, d: vs ? vs.d : 0, loop: !!(vs && vs.loop), muted: !!(vs && vs.muted) } : null,
    pins: app.data.pins.map(id => app.data.songs.find(s => s.id === id)).filter(Boolean).map(s => ({ id: s.id, title: s.title, author: s.author || '' })),
    plan: plan ? { name: plan.name, items: plan.items.map(it => ({ ...it, title: it.title || remoteItemTitle(it) })) } : null,
    pres: app.data.presentations.map(p => ({ id: p.id, name: p.name, n: p.pages.length, th: presUrl(p.pages[0].t || p.pages[0].f) })),
    mediaCount: app.data.media.length,
    mediaRev: mediaRev(),
    loop: { n, running: !!liveSpecial('loop') },
    bible: app.data.settings.bibleId,
    bibleName: (app.bibleList.find(b => b.id === app.data.settings.bibleId) || {}).name || '',
    presenter: presenterState(),
    songsTotal: app.data.songs.length,
    music: { n: app.data.music.length, playing: musicPlaying(), name: (musicTrack() || {}).name || '', vol: app.data.settings.musicVol }
  };
}
// для планшета проповідника: нотатка до слайда на екрані й що буде далі (як «режим доповідача» в Google Slides)
function presenterState() {
  if (!app.live.key || !app.live.key.startsWith('pres:') || !app.live.slide) return null;
  const p = app.data.presentations.find(x => 'pres:' + x.id === app.live.key); if (!p) return null;
  const L = presList(p), i = app.live.index;
  const nx = L[nextShown(L, app.live.end + 1, 1)];
  const k = L.filter(s => !s.skip).indexOf(L[i]);
  // на екрані місце з Біблії: телефону — повний текст, щоб читати просто з нього, і де це місце в розділі
  const s = L[i], all = s && s.insId ? L.filter(x => x.insId === s.insId) : [];
  const place = all.length && s.bref ? { ref: app.live.slide.ref || s.ref || s.label || '', text: app.live.slide.text || '', item: { type: 'bible', ...s.bref }, sel: [all[0].verse - 1, (all[all.length - 1].v2 || all[all.length - 1].verse) - 1] } : null;
  return {
    name: p.name, pos: k >= 0 ? k + 1 : 0, total: L.filter(s => !s.skip).length,
    note: app.live.slide.note || '', label: app.live.slide.label || '', place,
    next: nx ? { l: nx.label || '', th: nx.thumb || '', t: nx.insId ? (nx.text || '').slice(0, 200) : '', n: nx.note || '' } : null
  };
}
let remoteTimer = null, remoteStyleLast = '';
export function pushRemote() {
  if (!app.data || !app.data.settings.remoteEnabled) return;
  clearTimeout(remoteTimer);
  remoteTimer = setTimeout(() => {
    try {
      api.remoteState(toPhoneUrl(JSON.stringify(remoteState())));
      const st = toPhoneUrl(JSON.stringify(style()));
      if (st !== remoteStyleLast) { remoteStyleLast = st; api.remoteStyle(st); }
    } catch (e) { console.warn('remote push', e); }
  }, 120);
}
function checkItem(it) {
  if (!it || !R_TYPES.includes(it.type)) throw new Error('Невідомий тип');
  if (it.type === 'song' && !app.data.songs.some(s => s.id === it.id)) throw new Error('Цієї пісні вже немає');
  if (it.type === 'pres' && !app.data.presentations.some(p => p.id === it.id)) throw new Error('Цієї презентації вже немає');
  if (it.type === 'text' && !String(it.text || '').trim()) throw new Error('Порожній текст');
  if (it.type === 'bible') return { type: 'bible', bibleId: String(it.bibleId || app.data.settings.bibleId), book: +it.book, ch: +it.ch };
  if (it.type === 'text') return { type: 'text', text: String(it.text).slice(0, 5000) };
  if (it.type === 'media') return { type: 'media' };
  return { type: it.type, id: String(it.id) };
}
export async function remoteOpen(item) {
  const b = await buildSlides(item);
  const here = app.live.key === itemKey(item);
  return { item, title: b.title, sub: b.sub || '', slides: b.slides.map(remoteSlide), live: here ? [app.live.index, app.live.end] : null, rev: listRev(item) };
}
async function remoteBible(ref) {
  const bible = await getBible(app.data.settings.bibleId);
  const names = bible.books.map(b => b.name);
  const p = parseBibleQuery(ref, names);
  if (!p) throw new Error('Напишіть місце (Ів 3:16) або слова з цитати');
  if (p.kind === 'words') {
    if (!BibleSearch.queryWords(p.q).words.length) throw new Error('Напишіть кілька слів з цитати');
    const r = await runBibleSearch(p.q, p.scope, 40);
    return { search: true, title: p.scope ? `Пошук у: ${names[p.scope.book]} ${p.scope.chapter}` : 'Пошук за словами', results: r.results.map(x => ({ b: x.b, ch: x.ch, v: x.v, ref: x.ref, via: x.via, h: BibleSearch.highlight(x.text, r.stems, esc) })) };
  }
  const r = p.r;
  const book = bible.books[r.book];
  if (!book || !book.chapters.length) throw new Error('Цієї книги немає в перекладі «' + bible.name + '»');
  if (r.chapter < 1 || r.chapter > book.chapters.length) throw new Error(`У книзі «${book.name}» лише ${book.chapters.length} розділів`);
  const n = book.chapters[r.chapter - 1].length;
  const a = r.v1 ? Math.min(r.v1, n) - 1 : 0, z = r.v2 ? Math.min(Math.max(r.v2, r.v1), n) - 1 : a;
  const o = await remoteOpen({ type: 'bible', bibleId: app.data.settings.bibleId, book: r.book, ch: r.chapter });
  return { ...o, sel: r.v1 ? [a, z] : null, hasVerse: !!r.v1 };
}
async function remoteShow(item, a, z, u) {
  item = checkItem(item);
  a = Math.max(0, +a || 0); z = z == null ? a : Math.max(0, +z);
  if (u && a === z) {
    // телефон міг бачити старий порядок — шукаємо саме той слайд, який натиснули
    const b = await buildSlides(item), k = b.slides.findIndex(s => (s.uid || s.mediaId) === u);
    if (k < 0) { pushRemote(); throw new Error('Цей слайд на комп’ютері змінили. Список оновлено — натисніть ще раз.'); }
    a = z = k;
  }
  await loadItem(item, { sel: a, selEnd: z });
  if (!app.slides[a]) throw new Error('Такого слайда немає');
  goLive(a, z);
  return { ok: true };
}
export async function remoteExec(cmd) {
  const c = cmd.cmd, from = cmd.from || 'Телефон';
  switch (c) {
    case 'state': return remoteState();
    case 'next': clickerStep(1); return { ok: true };
    case 'prev': clickerStep(-1); return { ok: true };
    case 'hide': toggleHidden(); return { ok: true };
    case 'black': toggleBlack(); return { ok: true };
    case 'open': { const it = checkItem(cmd.item); const o = await remoteOpen(it); if (Array.isArray(cmd.sel)) o.sel = [+cmd.sel[0] || 0, +cmd.sel[1] || 0]; return o; }
    case 'show': { const r = await remoteShow(cmd.item, cmd.a, cmd.z, typeof cmd.u === 'string' ? cmd.u : ''); toast(`${from}: на екрані «${app.currentTitle}»`); return r; }
    case 'songs': return { list: searchSongs(cmd.q), total: app.data.songs.length };
    case 'bible': return remoteBible(String(cmd.ref || ''));
    case 'books': { const bible = await getBible(app.data.settings.bibleId); return { name: bible.name, books: bible.books.map((b, i) => ({ name: b.name, short: bible.books.length === 66 ? BibleRef.shortName(i) : '', n: (b.chapters || []).length })) }; }
    case 'text': { const r = await remoteShow({ type: 'text', text: cmd.text }, 0, 0); toast(`${from}: показано текст`); return r; }
    case 'media': return { rev: mediaRev(), list: app.data.media.map((m, i) => ({ i, id: m.id, kind: m.kind, name: m.name || (m.kind === 'text' ? (m.text || '').split('\n')[0] : ''), th: m.thumb || '', loop: !!m.loop })) };
    case 'video': if (!liveVideo()) throw new Error('Зараз на екрані немає відео'); videoCmd(['toggle', 'restart', 'mute', 'loop'].includes(cmd.action) ? cmd.action : 'toggle'); return { ok: true };
    case 'loop': startLoop(); return { ok: true };
    case 'countdown': { const min = Math.max(1, Math.min(180, +cmd.min || 5)); startCountdown(Date.now() + min * 60000 + 900); toast(`${from}: відлік ${min} хв`); return { ok: true }; }
    case 'music': {
      const act = cmd.action;
      if (act === 'toggle') musicToggle(); else if (act === 'next') musicNext(1); else if (act === 'fade') musicFadeOut();
      else if (act === 'vol') musicSetVol(app.data.settings.musicVol + (+cmd.d > 0 ? 10 : -10));
      else if (act === 'play' && cmd.id) await musicPlay(String(cmd.id));
      else if (act === 'list') return { list: app.data.music.map(t => ({ id: t.id, name: t.name, dur: t.dur || 0 })) };
      return { ok: true };
    }
    case 'stop': if (app.live.slide && (app.live.slide.countdown || app.live.slide.loop)) stopSpecial(); else if (!app.hidden) toggleHidden(); return { ok: true };
    default: throw new Error('Невідома команда');
  }
}
// ---- налаштування доступу ----
export async function applyRemote() {
  const S = app.data.settings;
  if (!/^\d{6}$/.test(S.remotePin || '')) { S.remotePin = randomPin(); save(); }
  if (!/^[a-f0-9]{32}$/.test(S.remoteSecret || '')) { S.remoteSecret = randomSecret(); save(); }
  try { remoteInfoCache = await api.remoteConfig({ enabled: !!S.remoteEnabled, pin: S.remotePin, secret: S.remoteSecret }); }
  catch (e) { remoteInfoCache = { running: false, error: e.message }; }
  if (S.remoteEnabled && remoteInfoCache && !remoteInfoCache.running) toast('Не вдалося ввімкнути керування з телефону: ' + (remoteInfoCache.error || ''), { err: true });
  remoteStyleLast = '';
  pushRemote(); renderRemoteBox();
}
function remoteUrl(withPin = true) {
  const i = remoteInfoCache; if (!i || !i.running || !i.addresses.length) return '';
  const ip = (i.addresses.find(a => a.address === app.data.settings.remoteIp) || i.addresses[0]).address;
  return `http://${ip}${i.port === 80 ? '' : ':' + i.port}/${withPin ? '?k=' + app.data.settings.remotePin : ''}`;
}
function qrSvg(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><path d="${d}" fill="#000"/></svg>`;
}
function renderRemoteBox() {
  const box = $('remoteBox'); if (!box) return;
  const S = app.data.settings, i = remoteInfoCache || {};
  let h = `<label class="chk"><input type="checkbox" id="remoteOn"${S.remoteEnabled ? ' checked' : ''}> Дозволити керування з телефону (iPhone чи Android у цій же Wi-Fi мережі)</label>`;
  if (S.remoteEnabled && i.running && i.addresses && i.addresses.length) {
    const url = remoteUrl();
    h += `<div class="rq"><div class="qr">${qrSvg(url)}</div><div class="ri">
      <div class="muted small">Наведіть камеру телефона на QR-код — і пульт відкриється в браузері. Або відкрийте адресу і введіть код:</div>
      <div class="addr">${esc(remoteUrl(false))}</div><div class="pin">${esc(S.remotePin)}</div></div></div>`;
    if (i.addresses.length > 1) h += `<div class="row"><span class="muted small grow">Мережа</span><select id="remoteIp">${i.addresses.map(a => `<option value="${a.address}"${a.address === (S.remoteIp || i.addresses[0].address) ? ' selected' : ''}>${esc(a.address)} (${esc(a.name)})</option>`).join('')}</select></div>`;
    h += `<div class="devs">${remoteClients.length ? remoteClients.map(c => `<div class="dev">${icon('phone')}<span>${esc(c.name)}</span><span class="muted">${esc(c.ip)}</span></div>`).join('') : '<div class="muted small">Поки жоден телефон не підключено.</div>'}</div>
      <div class="row"><button id="remoteNewPin"><i data-i="reset"></i>Новий код (відключить усі телефони)</button></div>
      <div class="muted small">Телефон лише керує показом — змінити пісні чи налаштування з нього не можна. Коли Windows спитає про доступ до мережі — поставте обидві галочки (приватні й загальнодоступні мережі) і натисніть «Дозволити». Якщо телефон не відкриває сторінку, у церковній Wi-Fi пристрої можуть бути ізольовані — тоді увімкніть на ноутбуці точку доступу (хот-спот) і підключіть телефон до неї.</div>`;
  } else if (S.remoteEnabled && i.running) {
    h += `<div class="muted small">Комп’ютер не підключений до жодної мережі. Підключіться до Wi-Fi або увімкніть точку доступу.</div>`;
  } else if (S.remoteEnabled && !i.running) {
    h += `<div class="muted small">Не вдалося запустити: ${esc(i.error || 'невідома причина')}</div>`;
  }
  box.innerHTML = h; hydrateIcons(box);
  $('remoteOn').onchange = e => { S.remoteEnabled = e.target.checked; save(); applyRemote(); };
  if ($('remoteIp')) $('remoteIp').onchange = e => { S.remoteIp = e.target.value; save(); renderRemoteBox(); };
  if ($('remoteNewPin')) $('remoteNewPin').onclick = guard(async () => {
    S.remotePin = randomPin(); save();
    remoteInfoCache = await api.remoteSetPin(S.remotePin);
    renderRemoteBox(); toast('Новий код: ' + S.remotePin);
  });
  const badge = $('remoteBadge');
  badge.classList.toggle('hidden', !(S.remoteEnabled && remoteClients.length));
  badge.querySelector('span').textContent = remoteClients.length;
  badge.title = 'Підключені телефони: ' + remoteClients.map(c => c.name).join(', ');
}
export function bindRemote() {
  api.onRemoteCmd(async (id, cmd) => {
    let r;
    try { r = await remoteExec(cmd || {}); } catch (e) { r = { error: e.message || String(e) }; }
    try { api.remoteReply(id, r && typeof r === 'object' ? JSON.parse(toPhoneUrl(JSON.stringify(r))) : r); } catch (e) { api.remoteReply(id, { error: String(e) }); }
  });
  api.onRemoteClients(list => {
    const before = remoteClients.length;
    remoteClients = list || [];
    if (remoteClients.length > before) toast(`Підключився телефон: ${remoteClients[remoteClients.length - 1].name}`);
    renderRemoteBox();
  });
  $('remoteBadge').onclick = () => $('styleDrawer').classList.remove('hidden');
  applyRemote();
}
