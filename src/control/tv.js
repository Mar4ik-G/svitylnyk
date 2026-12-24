// Телевізор: який дисплей, чи працює показ.
import { app, mode, style } from './state.js';
import { $, esc, on } from './util.js';
import { renderMonitors } from './live.js';

export function renderTv(d) {
  app.lastDisplays = d;
  app.outputOpen = d.outputOpen;
  const cur = d.list.find(x => x.id === d.current);
  const onExternal = cur && !cur.primary;
  const btn = $('tvStatus');
  let cls, label, title, text;
  if (!d.outputOpen) { cls = 'off'; label = 'Екран вимкнено'; title = 'Екран для телевізора вимкнено'; text = 'Натисніть «Увімкнути екран», щоб знову показувати текст.'; }
  else if (onExternal && d.fullscreen) { cls = 'ok'; label = 'Телевізор: показ працює'; title = 'Усе гаразд'; text = `Текст показується на телевізорі / проекторі (${cur.width}×${cur.height}).`; }
  else if (onExternal) { cls = 'warn'; label = 'Телевізор: не на весь екран'; title = 'Екран на телевізорі, але у вікні'; text = 'Натисніть «Весь екран / вікно».'; }
  else if (d.hasExternal) { cls = 'warn'; label = 'Екран на ноутбуці'; title = 'Телевізор підключено, але екран на ноутбуці'; text = 'Оберіть телевізор у списку нижче.'; }
  else { cls = 'warn'; label = 'Телевізор не знайдено'; title = 'Телевізор не підключено'; text = 'Поки телевізора немає, екран показується у вікні на цьому комп’ютері. Підключіть HDMI — Світильник сам перенесе екран.'; }
  btn.className = 'tv ' + cls;
  btn.querySelector('.lbl').textContent = label;
  $('tvPopTitle').textContent = title;
  $('tvPopText').textContent = text;
  $('displaySel').innerHTML = d.list.map(x => `<option value="${x.id}" ${x.id === d.current ? 'selected' : ''}>${esc(x.label)}</option>`).join('');
  $('btnOutput').innerHTML = icon('power') + (d.outputOpen ? 'Вимкнути екран' : 'Увімкнути екран');
  $('btnOutput').className = 'grow' + (d.outputOpen ? ' danger' : ' primary');
  $('btnFull').disabled = !d.outputOpen;
  const target = cur || d.list.find(x => !x.primary) || d.list[0];
  if (target && (target.width !== app.outRes.width || target.height !== app.outRes.height)) {
    app.outRes = { width: target.width, height: target.height };
    if (app.data) { $('monLiveInner').innerHTML = ''; $('monPrevInner').innerHTML = ''; renderMonitors(); }
  }
  if (app.data && d.outputOpen) api.live({ mode: mode(), slide: app.live.slide, style: style() });
}
export function bindTv() {
  on('tvStatus', 'onclick', e => { e.stopPropagation(); $('tvPop').classList.toggle('hidden'); });
  document.addEventListener('click', e => { if (!$('tvPop').contains(e.target) && e.target !== $('tvStatus')) $('tvPop').classList.add('hidden'); });
  on('btnOutput', 'onclick', () => { if (app.outputOpen) api.closeOutput(); else api.openOutput(); });
  on('btnFull', 'onclick', () => api.toggleFullscreen());
  on('displaySel', 'onchange', e => api.setDisplay(+e.target.value));
  addEventListener('resize', () => { clearTimeout(window._rz); window._rz = setTimeout(() => { $('monLiveInner').innerHTML = ''; $('monPrevInner').innerHTML = ''; renderMonitors(); }, 100); });
}
