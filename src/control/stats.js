// Статистика показів.
import { app } from './state.js';
import { $, esc, plural } from './util.js';
import { guard } from './errors.js';
import { toast } from './dialogs.js';
import { getBible, isLxx, toDisplayCh } from './bible.js';
import { loadItem } from './items.js';
import { setTab } from './tabs.js';

// Окремий стислий журнал по днях: які пісні звучали й що читали з Біблії. Не обрізається, як історія.
export const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export function statRecord(stats, item, v1, v2, t, title) {
  if (!item || !['song', 'bible'].includes(item.type)) return;
  const day = (stats.days[dayKey(t)] ||= { s: {}, b: {} });
  if (item.type === 'song') { if (item.id) day.s[item.id] = String(title || 'Пісня'); return; }
  if (!(item.book >= 0 && item.book < 66) || !(item.ch > 0) || !(v1 > 0)) return;
  const ch = item.book === 18 && isLxx(item.bibleId || '') ? BibleSearch.synodalPsalmToHebrew(item.ch) : item.ch;
  const k = item.book + ':' + ch, set = new Set(day.b[k] || []);
  for (let v = v1; v <= Math.max(v1, v2 || v1) && v < v1 + 60; v++) set.add(v);
  day.b[k] = [...set].sort((x, y) => x - y);
}
export function seedStats(d) {
  const st = { days: {} };
  for (const h of [...d.history].reverse()) { try { statRecord(st, h.item, h.item.v1, h.item.v2, h.t, h.title); } catch {} }
  return st;
}
const fmtDay = k => { const [y, m, d] = k.split('-').map(Number); const dt = new Date(y, m - 1, d); return dt.toLocaleDateString('uk-UA', { day: 'numeric', month: 'short', ...(y !== new Date().getFullYear() ? { year: 'numeric' } : {}) }); };
function daysAgo(k) { const [y, m, d] = k.split('-').map(Number); const t0 = new Date(); t0.setHours(0, 0, 0, 0); return Math.round((t0 - new Date(y, m - 1, d)) / 864e5); }
export function computeStats(period) {
  const cutoff = period ? dayKey(Date.now() - (period - 1) * 864e5) : '';
  const all = Object.keys(app.data.stats.days).sort();
  const keys = all.filter(k => k >= cutoff);
  const songs = new Map(), songsAll = new Map(), books = new Map(), chaps = new Map(), places = new Map();
  let verses = 0, ot = 0, nt = 0;
  const songTitle = (id, t) => (app.data.songs.find(s => s.id === id) || {}).title || t;
  for (const k of all) for (const [id, t] of Object.entries(app.data.stats.days[k].s || {})) {
    const o = songsAll.get(id) || { id, title: t, n: 0, last: '' }; o.n++; o.last = k; o.title = t; songsAll.set(id, o);
  }
  for (const k of keys) {
    const D = app.data.stats.days[k];
    for (const [id, t] of Object.entries(D.s || {})) { const o = songs.get(id) || { id, title: t, n: 0, last: '' }; o.n++; o.last = k; songs.set(id, o); }
    for (const [bc, vs] of Object.entries(D.b || {})) {
      const [b, c] = bc.split(':').map(Number);
      const bo = books.get(b) || { b, n: 0, v: 0, days: new Set() }; bo.days.add(k); bo.v += vs.length; books.set(b, bo);
      const co = chaps.get(bc) || { b, c, n: 0, v: 0, last: '' }; co.n++; co.v += vs.length; co.last = k; chaps.set(bc, co);
      verses += vs.length; if (b < 39) ot += vs.length; else nt += vs.length;
      // місця — суцільні шматки віршів, прочитані того дня
      for (let i = 0; i < vs.length;) {
        let j = i; while (j + 1 < vs.length && vs[j + 1] === vs[j] + 1) j++;
        const pk = `${b}:${c}:${vs[i]}:${vs[j]}`, po = places.get(pk) || { b, c, v1: vs[i], v2: vs[j], n: 0, last: '' }; po.n++; po.last = k; places.set(pk, po);
        i = j + 1;
      }
    }
  }
  for (const o of [...songs.values(), ...songsAll.values()]) o.title = songTitle(o.id, o.title);
  for (const o of books.values()) o.n = o.days.size;
  const byN = (a, b) => b.n - a.n || (b.last || '').localeCompare(a.last || '');
  const forgotten = [...songsAll.values()].filter(o => daysAgo(o.last) >= 60 && app.data.songs.some(s => s.id === o.id)).sort((a, b) => b.n - a.n || a.last.localeCompare(b.last));
  const usedIds = new Set(songsAll.keys());
  return {
    days: keys.filter(k => Object.keys(app.data.stats.days[k].s || {}).length || Object.keys(app.data.stats.days[k].b || {}).length).length,
    first: all[0] || '',
    songs: [...songs.values()].sort(byN), forgotten, never: app.data.songs.filter(s => !usedIds.has(s.id)).length,
    books: [...books.values()].sort((a, b) => b.n - a.n || b.v - a.v), chaps: [...chaps.values()].sort(byN), places: [...places.values()].sort(byN),
    verses, ot, nt
  };
}
let statsPeriod = 90;
export async function openStats() {
  $('statsModal').classList.remove('hidden');
  document.querySelectorAll('#statsPeriod button').forEach(b => b.classList.toggle('on', +b.dataset.p === statsPeriod));
  await renderStats();
}
export function closeStats() { $('statsModal').classList.add('hidden'); }
async function renderStats() {
  const box = $('statsBody');
  let names = [];
  try { names = (await getBible(app.data.settings.bibleId)).books.map(b => b.name); } catch {}
  const bn = b => names[b] || `Книга ${b + 1}`;
  const chDisp = (b, c) => toDisplayCh(b, c);
  const S = computeStats(statsPeriod);
  const bar = (n, max) => `<span class="sbar"><i style="width:${max ? Math.max(4, Math.round(n / max * 100)) : 0}%"></i></span>`;
  const per = { 30: 'за місяць', 90: 'за 3 місяці', 365: 'за рік', 0: 'за весь час' }[statsPeriod];
  if (!S.first) {
    box.innerHTML = `<div class="stats-empty">${icon('chart')}<div><b>Поки що порожньо</b><br>Статистика збирається сама: щойно ви покажете на екрані пісню чи вірш, це з’явиться тут. Ніякої окремої роботи не треба.</div></div>`;
    return;
  }
  const maxS = S.songs[0] ? S.songs[0].n : 0, maxB = S.books[0] ? S.books[0].n : 0;
  const tile = (n, l) => `<div class="tile"><b>${n}</b><span>${l}</span></div>`;
  const ref = (b, c, v1, v2) => `${bn(b)} ${chDisp(b, c)}${v1 ? ':' + v1 + (v2 && v2 !== v1 ? '–' + v2 : '') : ''}`;
  const heat = Array.from({ length: 66 }, (_, b) => { const o = S.books.find(x => x.b === b); const k = o && maxB ? Math.min(1, .18 + o.n / maxB * .82) : 0; return `<button class="hb" data-book="${b}" style="--k:${k}" title="${esc(bn(b))}${o ? ` — ${o.n} ${plural(o.n, 'день', 'дні', 'днів')}, ${o.v} ${plural(o.v, 'вірш', 'вірші', 'віршів')}` : ' — не читали'}"></button>`; });
  const otp = S.verses ? Math.round(S.ot / S.verses * 100) : 0;
  box.innerHTML = `
    <div class="tiles">${tile(S.days, plural(S.days, 'день служіння', 'дні служіння', 'днів служіння') + ' ' + per)}${tile(S.songs.length, plural(S.songs.length, 'різна пісня', 'різні пісні', 'різних пісень'))}${tile(S.chaps.length, plural(S.chaps.length, 'розділ Біблії', 'розділи Біблії', 'розділів Біблії'))}${tile(S.verses, plural(S.verses, 'вірш на екрані', 'вірші на екрані', 'віршів на екрані'))}</div>
    <div class="stats-cols">
      <section>
        <h3>${icon('music')}Пісні — найчастіше <span class="muted small">скільки днів звучала</span></h3>
        <ol class="srank">${S.songs.slice(0, 12).map(o => `<li data-song="${esc(o.id)}"><span class="t">${esc(o.title)}</span>${bar(o.n, maxS)}<span class="n">${o.n}×</span><span class="d">${fmtDay(o.last)}</span></li>`).join('') || '<li class="none">У цей період пісень не показували</li>'}</ol>
        <h3>${icon('history')}Давно не співали <span class="muted small">колись звучали, але понад 2 місяці тому</span></h3>
        <ol class="srank plain">${S.forgotten.slice(0, 8).map(o => `<li data-song="${esc(o.id)}"><span class="t">${esc(o.title)}</span><span class="n">${o.n}×</span><span class="d">${fmtDay(o.last)}</span></li>`).join('') || '<li class="none">Таких немає — усе співаєте регулярно</li>'}</ol>
        ${S.never ? `<div class="muted small sfoot">Ще ${S.never} ${plural(S.never, 'пісня', 'пісні', 'пісень')} з бібліотеки жодного разу не показувались на екрані${S.first ? ` (від ${fmtDay(S.first)})` : ''}.</div>` : ''}
      </section>
      <section>
        <h3>${icon('book')}Біблія — книги</h3>
        <div class="heat" title="Кожен квадратик — книга Біблії. Чим яскравіший — тим частіше читали. Наведіть, щоб побачити назву"><div class="hg ot">${heat.slice(0, 39).join('')}</div><div class="hg nt">${heat.slice(39).join('')}</div></div>
        <div class="muted small otl"><span class="ot">Старий Заповіт · ${otp}% віршів</span><span class="nt">Новий Заповіт · ${S.verses ? 100 - otp : 0}%</span></div>
        <ol class="srank">${S.books.slice(0, 8).map(o => `<li data-book="${o.b}"><span class="t">${esc(bn(o.b))}</span>${bar(o.n, maxB)}<span class="n">${o.n} ${plural(o.n, 'день', 'дні', 'днів')}</span></li>`).join('') || '<li class="none">У цей період Біблію не відкривали на екрані</li>'}</ol>
        <h3>${icon('bookmark')}Місця, які читали найчастіше</h3>
        <ol class="srank plain">${S.places.slice(0, 8).map(o => `<li data-place="${o.b}:${o.c}:${o.v1}:${o.v2}"><span class="t">${esc(ref(o.b, o.c, o.v1, o.v2))}</span><span class="n">${o.n}×</span><span class="d">${fmtDay(o.last)}</span></li>`).join('') || '<li class="none">—</li>'}</ol>
        <h3>${icon('list-plus')}Розділи</h3>
        <ol class="srank plain">${S.chaps.slice(0, 6).map(o => `<li data-place="${o.b}:${o.c}:0:0"><span class="t">${esc(ref(o.b, o.c))}</span><span class="n">${o.n} ${plural(o.n, 'день', 'дні', 'днів')}</span><span class="d">${fmtDay(o.last)}</span></li>`).join('') || '<li class="none">—</li>'}</ol>
      </section>
    </div>
    <div class="muted small sfoot">Клацніть пісню чи місце — і воно відкриється в перегляді. Рахується один раз на день, скільки б разів не показували. Статистика збирається від ${fmtDay(S.first)}.</div>`;
  box.querySelectorAll('[data-song]').forEach(li => li.onclick = guard(async () => { const id = li.dataset.song; if (!app.data.songs.some(s => s.id === id)) return toast('Цієї пісні вже немає в бібліотеці', { err: true }); closeStats(); setTab('songs'); await loadItem({ type: 'song', id }); }));
  box.querySelectorAll('[data-place]').forEach(li => li.onclick = guard(async () => {
    const [b, c, v1, v2] = li.dataset.place.split(':').map(Number);
    closeStats(); setTab('bible');
    await loadItem({ type: 'bible', bibleId: app.data.settings.bibleId, book: b, ch: toDisplayCh(b, c) }, v1 ? { sel: v1 - 1, selEnd: v2 - 1 } : {});
  }));
  box.querySelectorAll('[data-book]').forEach(el => el.onclick = guard(async () => {
    const b = +el.dataset.book, o = S.chaps.find(x => x.b === b);
    closeStats(); setTab('bible');
    await loadItem({ type: 'bible', bibleId: app.data.settings.bibleId, book: b, ch: o ? toDisplayCh(b, o.c) : 1 });
  }));
}
export function bindStats() {
  $('btnStats').onclick = guard(openStats);
  $('btnStatsClose').onclick = closeStats;
  $('statsModal').addEventListener('mousedown', e => { if (e.target === $('statsModal')) closeStats(); });
  document.querySelectorAll('#statsPeriod button').forEach(b => b.onclick = guard(async () => { statsPeriod = +b.dataset.p; document.querySelectorAll('#statsPeriod button').forEach(x => x.classList.toggle('on', x === b)); await renderStats(); }));
}
