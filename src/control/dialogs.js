// Повідомлення внизу, запитання й вікно-список.
import { $, esc, on } from './util.js';
import { guard } from './errors.js';

export function toast(msg, opts = {}) {
  const t = $('toast');
  $('toastText').textContent = msg;
  t.className = 'toast' + (opts.err ? ' err' : '');
  const b = $('toastAction');
  if (opts.action) { b.textContent = opts.action; b.classList.remove('hidden'); b.onclick = () => { t.classList.add('hidden'); opts.onAction(); }; }
  else b.classList.add('hidden');
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.add('hidden'), opts.ms || (opts.action ? 7000 : opts.err ? 5000 : 2500));
}

// buttons: [{label, value, primary, danger}]
// select — { options: [[значення, назва]], newValue }: список; для newValue поруч з'являється поле. Відповідь тоді — { select, input }
export function ask({ title, text = '', input = null, area = null, select = null, buttons }) {
  return new Promise(res => {
    $('askTitle').textContent = title;
    $('askText').textContent = text;
    const multi = area !== null;
    const inp = multi ? $('askArea') : $('askInput');
    $('askInput').classList.toggle('hidden', multi || input === null);
    $('askArea').classList.toggle('hidden', !multi);
    $('askModal').querySelector('.dialog').classList.toggle('wide', multi);
    const hasInput = multi || input !== null, sel = $('askSelect');
    sel.classList.toggle('hidden', !select);
    if (select) {
      sel.innerHTML = select.options.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
      sel.onchange = () => { $('askInput').classList.toggle('hidden', sel.value !== select.newValue); $('askInput').classList.remove('invalid'); if (sel.value === select.newValue) $('askInput').focus(); };
      $('askInput').placeholder = 'Назва нового збірника';
      sel.onchange();
    } else $('askInput').placeholder = '';
    inp.value = (multi ? area : input) || '';
    const box = $('askButtons'); box.innerHTML = '<span class="spacer"></span>';
    const val = () => multi ? inp.value.replace(/\r/g, '').trim() : inp.value.trim();
    const answer = () => {
      if (!select) return done(val());
      if (sel.value === select.newValue && !val()) { inp.classList.add('invalid'); inp.focus(); return; }
      done({ select: sel.value, input: val() });
    };
    const done = v => { $('askModal').classList.add('hidden'); inp.onkeydown = null; res(v); };
    buttons = buttons || (hasInput ? [{ label: 'Скасувати', value: null }, { label: 'OK', value: '__input', primary: true }] : [{ label: 'OK', value: true, primary: true }]);
    for (const b of buttons) {
      const el = document.createElement('button');
      el.textContent = b.label;
      if (b.primary) el.className = 'primary';
      if (b.danger) el.className = 'danger';
      el.onclick = () => b.value === '__input' ? answer() : done(b.value);
      box.appendChild(el);
    }
    inp.onkeydown = e => {
      if (e.key === 'Escape') done(null);
      else if (e.key === 'Enter' && (!multi || e.ctrlKey || e.metaKey)) { e.preventDefault(); answer(); }
    };
    $('askModal').classList.remove('hidden');
    setTimeout(() => { if (select) sel.focus(); else if (hasInput) { inp.focus(); if (!multi) inp.select(); } else box.lastChild.focus(); });
    $('askModal')._cancel = () => done(null);
  });
}
export const confirmAsk = (title, text, yes = 'Так', danger = true) => ask({ title, text, buttons: [{ label: 'Скасувати', value: false }, { label: yes, value: true, primary: !danger, danger }] });
export const anyModalOpen = () => ['songModal', 'askModal', 'helpModal', 'listModal', 'cdModal', 'styleModal', 'statsModal', 'bpModal', 'preachModal'].some(id => !$(id).classList.contains('hidden'));
export function showList(title, text, items) {
  $('listTitle').textContent = title; $('listText').textContent = text;
  const ul = $('listBody'); ul.innerHTML = '';
  if (!items.length) ul.innerHTML = '<li class="empty-li">Тут порожньо</li>';
  for (const it of items) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="t">${esc(it.label)}</span><span class="s">${esc(it.sub || '')}</span>`;
    for (const a of it.actions || [{ label: it.action, onClick: it.onClick }]) {
      const b = document.createElement('button'); b.className = 'act' + (a.danger ? ' danger' : ''); b.textContent = a.label;
      b.onclick = guard(() => a.onClick(li));
      li.appendChild(b);
    }
    ul.appendChild(li);
  }
  $('listModal').classList.remove('hidden');
}
export function bindDialogs() {
  on('btnListClose', 'onclick', () => $('listModal').classList.add('hidden'));
  api.onNotify(msg => toast(msg, { ms: 5000 }));
}
