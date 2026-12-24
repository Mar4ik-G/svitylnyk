// Закріплені пісні.
import { app } from './state.js';
import { $, esc, on } from './util.js';
import { guard } from './errors.js';
import { save } from './saving.js';
import { confirmAsk, toast } from './dialogs.js';
import { loadItem } from './items.js';
import { renderSongList } from './songs.js';

export function isPinned(id) { return app.data.pins.includes(id); }
export function togglePin(id, on = !isPinned(id)) {
  app.data.pins = app.data.pins.filter(x => x !== id);
  if (on) app.data.pins.push(id);
  save(); renderSongList(); renderPinned(); updatePinBtn();
  if (on) { const s = app.data.songs.find(x => x.id === id); toast(`Закріплено: «${s ? s.title : ''}»`); }
}
export function updatePinBtn() {
  const b = $('btnPin'); if (!b) return;
  const song = app.current && app.current.type === 'song';
  b.classList.toggle('hidden', !song);
  if (!song) return;
  const on = isPinned(app.current.id);
  b.classList.toggle('on', on);
  b.querySelector('span').textContent = on ? 'Закріплено' : 'Закріпити';
  b.title = on ? 'Відкріпити цю пісню' : 'Закріпити пісню зліва, щоб швидко відкрити під час служіння';
}
export function renderPinned() {
  const box = $('pinBox'); if (!box) return;
  const songs = app.data.pins.map(id => app.data.songs.find(s => s.id === id)).filter(Boolean);
  const open = app.data.settings.recentOpen?.pins !== false;
  box.innerHTML = `<div class="recent-head"><button class="link rtoggle">${icon(open ? 'chev-down' : 'chev-right')}${icon('pin')}Закріплені пісні${songs.length ? ` <span class="cnt">· ${songs.length}</span>` : ''}</button><span class="spacer"></span>${songs.length ? '<button class="link rclear" title="Відкріпити всі (самі пісні залишаться)">очистити</button>' : ''}</div>`;
  box.querySelector('.rtoggle').onclick = () => { app.data.settings.recentOpen = { ...(app.data.settings.recentOpen || {}), pins: !open }; save(); renderPinned(); };
  const clr = box.querySelector('.rclear');
  if (clr) clr.onclick = guard(async () => {
    if (await confirmAsk('Відкріпити всі пісні?', 'Список закріплених буде очищено. Самі пісні залишаться в бібліотеці.', 'Очистити')) { app.data.pins = []; save(); renderPinned(); renderSongList(); updatePinBtn(); }
  });
  box.classList.toggle('closed', !open);
  if (!open) return;
  const ul = document.createElement('ul'); ul.className = 'list';
  if (!songs.length) ul.innerHTML = `<li class="empty-li">Натисніть ${icon('pin')} біля пісні, щоб закріпити її тут, — наприклад, пісні на сьогоднішнє служіння.</li>`;
  songs.forEach((s, i) => {
    const li = document.createElement('li'); li.draggable = true;
    if (app.current && app.current.type === 'song' && app.current.id === s.id) li.classList.add('active');
    li.innerHTML = `<span class="pnum">${i + 1}</span><span class="t">${esc(s.title)}</span><button class="x" title="Відкріпити">${icon('x')}</button>`;
    li.title = 'Клік — відкрити. Перетягніть, щоб змінити порядок';
    li.onclick = guard(e => { if (e.target.closest('.x')) return togglePin(s.id, false); return loadItem({ type: 'song', id: s.id }); });
    li.ondragstart = e => e.dataTransfer.setData('text/x-pin', String(i));
    li.ondragover = e => { if ([...e.dataTransfer.types].includes('text/x-pin')) { e.preventDefault(); li.classList.add('dragover'); } };
    li.ondragleave = () => li.classList.remove('dragover');
    li.ondrop = e => {
      const from = +e.dataTransfer.getData('text/x-pin'); li.classList.remove('dragover');
      if (isNaN(from) || from === i) return;
      e.preventDefault(); e.stopPropagation();
      const ids = songs.map(x => x.id); const [x] = ids.splice(from, 1); ids.splice(i, 0, x);
      app.data.pins = ids; save(); renderPinned();
    };
    ul.appendChild(li);
  });
  box.appendChild(ul);
}
export function bindPins() {
  on('btnPin', 'onclick', () => { if (app.current && app.current.type === 'song') togglePin(app.current.id); });
}
