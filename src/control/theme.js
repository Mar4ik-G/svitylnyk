// Вигляд самого пульта: тема й ширина колонок.
import { app } from './state.js';
import { $ } from './util.js';
import { save } from './saving.js';
import { renderMonitors } from './live.js';

const UI_THEMES = [
  { id: 'dark', name: 'Темна', sw: ['#15171c', '#262a34', '#f2b544'] },
  { id: 'light', name: 'Світла', sw: ['#eceff4', '#ffffff', '#e0a020'] },
  { id: 'navy', name: 'Синя ніч', sw: ['#0d1524', '#1b2a47', '#4fa8ff'] },
  { id: 'contrast', name: 'Великий контраст', sw: ['#000000', '#161616', '#ffd400'] }
];
const UI_SKINS = [
  { id: 'standard', name: 'Стандартний', note: 'як зараз' },
  { id: 'studio', name: 'Студія', note: 'графіт, як пульт трансляції' },
  { id: 'light', name: 'Світлий', note: 'спокійний, як папір' },
  { id: 'big', name: 'Великий', note: 'крупні кнопки й текст' }
];
export function applyUiTheme() {
  const id = UI_THEMES.find(t => t.id === app.data.settings.uiTheme) ? app.data.settings.uiTheme : 'dark';
  document.body.dataset.ui = id;
  const skin = UI_SKINS.find(t => t.id === app.data.settings.uiSkin) ? app.data.settings.uiSkin : 'standard';
  if (skin === 'standard') delete document.body.dataset.skin; else document.body.dataset.skin = skin;
  const sb = $('uiSkins'); sb.innerHTML = '';
  for (const t of UI_SKINS) {
    const b = document.createElement('button');
    if (t.id === skin) b.className = 'on';
    b.innerHTML = `<span class="sk"><b>${t.name}</b><span>${t.note}</span></span>`;
    b.onclick = () => { app.data.settings.uiSkin = t.id; save(); applyUiTheme(); renderMonitors(); };
    sb.appendChild(b);
  }
  $('uiThemes').classList.toggle('dim', skin !== 'standard');
  $('uiThemes').title = skin !== 'standard' ? 'Кольори задає вибраний дизайн пульта. Ці теми діють для «Стандартного».' : '';
  const box = $('uiThemes'); box.innerHTML = '';
  for (const t of UI_THEMES) {
    const b = document.createElement('button');
    if (t.id === id) b.className = 'on';
    b.innerHTML = `<span class="sw2">${t.sw.map(c => `<i style="background:${c}"></i>`).join('')}</span>${t.name}`;
    b.onclick = () => { app.data.settings.uiTheme = t.id; save(); applyUiTheme(); };
    box.appendChild(b);
  }
}
const COL_DEFAULT = { left: 360, right: 340 };
const COL_LIMIT = { left: [240, 560], right: [260, 720] };
export function applyColumns() {
  const L = app.data.settings.layout || {};
  const clamp = (side, v) => Math.max(COL_LIMIT[side][0], Math.min(COL_LIMIT[side][1], v || COL_DEFAULT[side]));
  const g = document.querySelector('.grid');
  g.style.setProperty('--left-w', clamp('left', L.left) + 'px');
  g.style.setProperty('--right-w', clamp('right', L.right) + 'px');
}
export function refreshMonitorSize() { $('monLiveInner').innerHTML = ''; $('monPrevInner').innerHTML = ''; renderMonitors(); }
export function bindGutters() {
  document.querySelectorAll('.gutter').forEach(gu => {
    const side = gu.dataset.side;
    gu.onmousedown = e => {
      e.preventDefault();
      const startX = e.clientX;
      const panel = gu.parentElement;
      const startW = panel.getBoundingClientRect().width;
      document.body.classList.add('resizing'); gu.classList.add('drag');
      let raf = 0;
      const move = ev => {
        const dx = ev.clientX - startX;
        let w = side === 'left' ? startW + dx : startW - dx;
        w = Math.max(COL_LIMIT[side][0], Math.min(COL_LIMIT[side][1], w));
        // центральна колонка має лишатися щонайменше 360 px
        const other = side === 'left' ? $('slides').closest('.grid').children[2].getBoundingClientRect().width : $('slides').closest('.grid').children[0].getBoundingClientRect().width;
        w = Math.min(w, innerWidth - other - 360);
        app.data.settings.layout = { ...(app.data.settings.layout || {}), [side]: Math.round(w) };
        applyColumns();
        cancelAnimationFrame(raf); raf = requestAnimationFrame(refreshMonitorSize);
      };
      const up = () => {
        document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up);
        document.body.classList.remove('resizing'); gu.classList.remove('drag');
        refreshMonitorSize(); save();
      };
      document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
    };
    gu.ondblclick = () => { app.data.settings.layout = { ...(app.data.settings.layout || {}), [side]: COL_DEFAULT[side] }; applyColumns(); refreshMonitorSize(); save(); };
  });
}
