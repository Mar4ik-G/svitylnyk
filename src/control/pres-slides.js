// Слайди презентації: порядок, сховані, вірші між слайдами, нотатки.
import { app } from './state.js';
import { $, plural } from './util.js';
import { guard } from './errors.js';
import { save } from './saving.js';
import { ask, toast } from './dialogs.js';
import { getBible, isLxx, noVerse } from './bible.js';
import { loadItem, SUP } from './items.js';
import { presUrl, renderPresList } from './pres.js';
import { pushRemote } from './phone.js';

function presSlide(p, i, num = i + 1) {
  const pg = p.pages[i], n = p.pages.length;
  return { kind: 'media', label: `Слайд ${num}`, text: p.name, ref: `${p.name} · слайд ${num} з ${n}`, presId: p.id, thumb: presUrl(pg.t || pg.f), num,
    media: { kind: 'image', url: presUrl(pg.f), fit: 'contain', w: pg.w, h: pg.h, rot: 0, zoom: 0, px: 0, py: 0 } };
}

export const presCache = new Map();          // id → зібраний список слайдів (сторінки + вставки з Біблії)
export const SUPS = n => String(n).replace(/\d/g, d => SUP[d]);
export const chFor = (bibleId, b, canon) => b === 18 && isLxx(bibleId) ? BibleSearch.hebrewPsalmToSynodal(canon) : canon;
export const canonFor = (bibleId, b, ch) => b === 18 && isLxx(bibleId) ? BibleSearch.synodalPsalmToHebrew(ch) : ch;
export async function presBibleSlides(x) {
  let bible, bid = x.bibleId;
  try { bible = await getBible(bid); } catch { bid = app.data.settings.bibleId; bible = await getBible(bid); }
  const book = bible.books[x.book], vs = (book && book.chapters[x.ch - 1]) || [];
  const name = book ? book.name : '?';
  const v1 = Math.max(1, x.v1), v2 = Math.max(v1, Math.min(x.v2 || v1, vs.length || v1));
  const list = []; for (let v = v1; v <= v2; v++) list.push({ v, t: (vs[v - 1] || '').trim() || '(у цьому перекладі вірша немає)' });
  // порожні вірші пропускаємо; якщо порожнє все місце — беремо наступний вірш із текстом
  if (list.some(o => noVerse(vs[o.v - 1]))) {
    const full = list.filter(o => !noVerse(vs[o.v - 1]));
    if (!full.length) { const k = vs.findIndex((t, i) => i >= v2 && !noVerse(t)); if (k >= 0) full.push({ v: k + 1, t: vs[k].trim() }); }
    if (full.length) list.splice(0, list.length, ...full);
  }
  const f1 = list[0].v, f2 = list[list.length - 1].v;
  const refR = `${name} ${x.ch}:${f1}${f2 > f1 ? '-' + f2 : ''}`;
  const base = { kind: 'bible', insId: x.id, bref: { bibleId: bid, book: x.book, ch: x.ch } };
  if (x.joined) return [{ ...base, uid: x.id, label: refR.replace('-', '–'), text: list.map(o => SUPS(o.v) + ' ' + o.t).join(' '), ref: refR, verse: f1, v2: f2, insFirst: true, insN: list.length }];
  return list.map((o, k) => ({ ...base, uid: x.id + ':' + o.v, label: `${name} ${x.ch}:${o.v}`, text: o.t, ref: `${name} ${x.ch}:${o.v}`, verse: o.v, insFirst: k === 0, insN: list.length, insRef: refR.replace('-', '–') }));
}
export async function buildPresSlides(p) {
  // порядок — p.order (сторінки й місця з Біблії разом); оператор може його міняти перетягуванням
  const order = PresOrder.ensure(p);
  const ins = new Map((p.inserts || []).map(x => [x.id, x]));
  const skip = new Set(p.skip || []), out = [];
  for (const t of order) {
    const note = (p.notes && p.notes[t]) || '';
    if (PresOrder.isPage(t)) { const i = +t.slice(1); out.push({ ...presSlide(p, i), uid: t, page: i, note }); continue; }   // номер — як у файлі, навіть після перестановки
    try { out.push(...(await presBibleSlides(ins.get(t))).map(s => ({ ...s, note }))); } catch (e) { console.warn('pres bible', e); }
  }
  for (const s of out) if (skip.has(s.uid)) s.skip = true;
  presCache.set(p.id, out);
  return out;
}
export const presList = p => presCache.get(p.id) || PresOrder.ensure(p).filter(PresOrder.isPage).map(t => { const i = +t.slice(1); return { ...presSlide(p, i), uid: t, page: i }; });
export function presSub(p) {
  const n = p.pages.length, ni = (p.inserts || []).length, ns = (p.skip || []).length;
  return `${n} ${plural(n, 'слайд', 'слайди', 'слайдів')}` + (ni ? ` + ${ni} з Біблії` : '') + (ns ? ` · ${ns} ${plural(ns, 'схований', 'сховані', 'схованих')}` : '');
}
// наступний слайд, який не сховано (для «Далі», клікера й телефона)
export function nextShown(list, from, dir) {
  let i = from;
  while (i >= 0 && i < list.length && list[i] && list[i].skip) i += dir;
  return i;
}
// після зміни вставок — перебудувати й не загубити слайд, що на екрані
export async function presRefresh(p, focusUid) {
  const wasLive = app.live.key === 'pres:' + p.id, liveUid = wasLive && app.live.slide ? app.live.slide.uid : null;
  const curOpen = app.current && app.current.type === 'pres' && app.current.id === p.id;
  const selUid = curOpen && app.sel >= 0 && app.slides[app.sel] ? app.slides[app.sel].uid : null;
  const list = await buildPresSlides(p);
  if (wasLive && liveUid) {
    const i = list.findIndex(s => s.uid === liveUid);
    if (i >= 0) app.live = { ...app.live, index: i, end: i, slide: { ...list[i], media: list[i].media ? { ...list[i].media } : undefined } };
  }
  if (curOpen) {
    let i = focusUid ? list.findIndex(s => s.uid === focusUid || s.uid.startsWith(focusUid + ':')) : -1;
    if (i < 0 && selUid) i = list.findIndex(s => s.uid === selUid);
    await loadItem(app.current, i >= 0 ? { sel: i } : {});
    if (focusUid && i >= 0) requestAnimationFrame(() => { const el = $('slides').children[i]; el && el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
  }
  renderPresList(); pushRemote();
}
// нотатки для проповідника до слайда: видно на планшеті (режим «ведучого»), на екран не йдуть
export async function editPresNote(p, s) {
  const tok = PresOrder.tokenOf(s);
  const name = s.insId ? (s.insRef || s.label) : `слайд ${s.num || s.page + 1}`;
  const t = await ask({ title: `Нотатка до: ${name}`, text: 'Коротко, про що говорити на цьому слайді. Її бачить лише проповідник на телефоні чи планшеті, на екран вона не йде. Ctrl/⌘ + Enter — зберегти.', area: (p.notes && p.notes[tok]) || '' });
  if (t === null || t === undefined) return;
  setPresNote(p, tok, t);
  save(); await presRefresh(p, tok);
  toast(t.trim() ? 'Нотатку збережено' : 'Нотатку прибрано');
}
export function setPresNote(p, tok, text) {
  p.notes ||= {};
  const v = String(text || '').replace(/\r/g, '').trim().slice(0, 4000);
  if (v) p.notes[tok] = v; else delete p.notes[tok];
}
export async function togglePresSkip(p, uid) {
  const s = new Set(p.skip || []);
  if (s.has(uid)) s.delete(uid); else s.add(uid);
  p.skip = [...s]; save();
  await presRefresh(p);
  toast(s.has(uid) ? 'Слайд сховано: «Далі» й клікер його пропустять. Показати можна, клацнувши його вручну.' : 'Слайд знову показується');
}
export async function removePresInsert(p, insId) {
  const x = (p.inserts || []).find(i => i.id === insId); if (!x) return;
  const ref = (presList(p).find(s => s.insId === insId) || {}).insRef || (presList(p).find(s => s.insId === insId) || {}).label || 'місце';
  if (app.live.key === 'pres:' + p.id && app.live.slide && app.live.slide.insId === insId && !app.hidden && !app.black) { toast('Це місце зараз на екрані. Спершу перейдіть на інший слайд.', { err: true }); return; }
  const order0 = PresOrder.ensure(p).slice();
  p.inserts = p.inserts.filter(i => i.id !== insId);
  p.skip = (p.skip || []).filter(u => u !== insId && !u.startsWith(insId + ':'));
  p.order = order0.filter(t => t !== insId);
  save(true);
  await presRefresh(p);
  toast(`«${ref}» прибрано з презентації`, { action: 'Повернути', onAction: guard(async () => { p.inserts.push(x); p.order = order0; PresOrder.ensure(p); PresOrder.syncAfter(p); save(true); await presRefresh(p, x.id); }) });
}
export function presInsertPos() {
  // куди вставляти з кнопки вгорі: після вибраного слайда, інакше в кінець
  const p = app.current && app.current.type === 'pres' && app.data.presentations.find(x => x.id === app.current.id);
  if (!p) return null;
  const s = app.sel >= 0 ? app.slides[Math.max(app.sel, app.selEnd)] : null;
  return { p, afterTok: s ? PresOrder.tokenOf(s) : null };   // null — у кінець
}
