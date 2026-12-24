// Історія показів і «Нещодавні» у вкладках.
import { app, textTitle } from './state.js';
import { $, esc, fmtWhen } from './util.js';
import { guard } from './errors.js';
import { save, saveLater } from './saving.js';
import { confirmAsk, toast } from './dialogs.js';
import { composeSlide, loadItem } from './items.js';
import { statRecord } from './stats.js';

export function addHistory(item, a, z) {
  if (!['song', 'bible', 'text'].includes(item.type)) return;
  let title;
  if (item.type === 'song') { const s = app.data.songs.find(x => x.id === item.id); title = s ? s.title : 'Пісня'; }
  else if (item.type === 'text') title = textTitle(item.text);
  else { const sl = composeSlide(a, z); title = sl ? sl.ref : app.currentTitle; }
  if (item.type !== 'text') { try { statRecord(app.data.stats, item, a + 1, z + 1, Date.now(), title); } catch (e) { console.warn('stats', e); } }
  const kind = item.type;
  const last = app.data.history.find(h => (h.item.type || 'bible') === kind);
  if (last && last.title === title && Date.now() - last.t < 10 * 60 * 1000) return;
  app.data.history.unshift({ t: Date.now(), item: { ...item, v1: a + 1, v2: z + 1 }, title });
  if (app.data.history.length > 3000) app.data.history.length = 3000;
  saveLater();
  renderRecent(kind);
}
const RECENT_TITLE = { song: 'Нещодавно показані пісні', bible: 'Нещодавно показані вірші', text: 'Нещодавно показаний текст' };
export function renderRecent(kind) {
  const box = document.querySelector(`.recent[data-kind="${kind}"]`);
  if (!box) return;
  const all = app.data.history.filter(h => h.item.type === kind);
  const seen = new Set();
  const list = all.filter(h => { if (seen.has(h.title)) return false; seen.add(h.title); return true; }).slice(0, box._full ? 300 : 12);
  const open = app.data.settings.recentOpen?.[kind] !== false;
  box.innerHTML = `<div class="recent-head"><button class="link rtoggle">${icon(open ? 'chev-down' : 'chev-right')}${icon('history')}${RECENT_TITLE[kind]}</button><span class="spacer"></span>${all.length ? '<button class="link rclear" title="Очистити цю історію">очистити</button>' : ''}</div>`;
  box.querySelector('.rtoggle').onclick = () => { app.data.settings.recentOpen = { ...(app.data.settings.recentOpen || {}), [kind]: !open }; save(); renderRecent(kind); };
  const clr = box.querySelector('.rclear');
  if (clr) clr.onclick = guard(async () => {
    if (await confirmAsk('Очистити історію?', `${RECENT_TITLE[kind]} — список буде очищено. Самі пісні й тексти залишаться.`, 'Очистити')) {
      app.data.history = app.data.history.filter(h => h.item.type !== kind); save(); renderRecent(kind);
    }
  });
  box.classList.toggle('closed', !open);
  if (!open) return;
  const ul = document.createElement('ul'); ul.className = 'list';
  if (!list.length) ul.innerHTML = `<li class="empty-li">Тут з’являтиметься те, що ви показували на екрані.</li>`;
  for (const h of list) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="t">${esc(h.title)}</span><span class="s">${fmtWhen(h.t)}</span>`;
    li.title = 'Клік — відкрити';
    li.onclick = guard(() => openFromHistory(h));
    ul.appendChild(li);
  }
  if (all.length > list.length && !box._full) {
    const li = document.createElement('li'); li.className = 'more';
    li.innerHTML = '<span class="t">Показати всю історію…</span>';
    li.onclick = () => { box._full = true; renderRecent(kind); };
    ul.appendChild(li);
  }
  box.appendChild(ul);
}

export function renderAllRecent() { ['song', 'bible', 'text'].forEach(renderRecent); }
async function openFromHistory(h) {
  const it = h.item;
  if (it.type === 'song') {
    if (app.data.songs.find(s => s.id === it.id)) await loadItem({ type: 'song', id: it.id });
    else toast('Цієї пісні вже немає в бібліотеці', { err: true });
  } else if (it.type === 'text') {
    $('freeText').value = it.text;
    await loadItem({ type: 'text', text: it.text }, { sel: 0, selEnd: 0 });
    toast('Текст відкрито. Клацніть слайд або Enter, щоб показати');
  } else {
    await loadItem({ type: 'bible', bibleId: it.bibleId, book: it.book, ch: it.ch }, { sel: it.v1 - 1, selEnd: it.v2 - 1 });
    toast('Вірш підсвічено. Клацніть його або натисніть Enter, щоб показати');
  }
}
