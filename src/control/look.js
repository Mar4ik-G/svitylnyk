// Вигляд тексту на екрані: шрифти, кольори, фон.
import { app, mode, style } from './state.js';
import { $, esc } from './util.js';
import { guard } from './errors.js';
import { pickBackground } from './background.js';
import { save } from './saving.js';
import { confirmAsk, toast } from './dialogs.js';
import { composeSlide, loadItem } from './items.js';
import { renderSlides } from './slides.js';
import { renderMonitors } from './live.js';
import { presUrl } from './pres.js';

const PRESETS = [
  { name: 'Класика', s: { textColor: '#ffffff', bgColor: '#000000', bgImage: '', refColor: '#ffd36b', shadowStrength: 70, outlineWidth: 0 } },
  { name: 'Ніч', s: { textColor: '#ffffff', bgColor: '#0d1b3d', bgImage: '', refColor: '#9cc3ff', shadowStrength: 70, outlineWidth: 0 } },
  { name: 'Тепло', s: { textColor: '#fff4dc', bgColor: '#3a1f0b', bgImage: '', refColor: '#ffc46b', shadowStrength: 70, outlineWidth: 0 } },
  { name: 'Світлий', s: { textColor: '#111111', bgColor: '#f5f3ee', bgImage: '', refColor: '#8a5a00', shadowStrength: 0, outlineWidth: 0 } },
  { name: 'Жовтий', s: { textColor: '#ffe14d', bgColor: '#000000', bgImage: '', refColor: '#ffffff', shadowStrength: 70, outlineWidth: 0 } },
  { name: 'Хромакей', s: { textColor: '#ffffff', bgColor: '#00b140', bgImage: '', refColor: '#ffffff', shadowStrength: 60, outlineWidth: 1, outlineColor: '#000000', valign: 'bottom' } }
];
// готові поєднання шрифту, товщини та інтервалів
const FONT_PRESETS = [
  { name: 'Сучасний', s: { fontFamily: 'Montserrat', fontUrl: '', fontWeight: 700, italic: false, uppercase: false, letterSpacing: 0, lineHeight: 1.25 } },
  { name: 'Строгий', s: { fontFamily: 'Oswald', fontUrl: '', fontWeight: 500, italic: false, uppercase: true, letterSpacing: 3, lineHeight: 1.2 } },
  { name: 'Легкий', s: { fontFamily: 'Manrope', fontUrl: '', fontWeight: 500, italic: false, uppercase: false, letterSpacing: 0, lineHeight: 1.35 } },
  { name: 'Класичний', s: { fontFamily: 'PT Serif', fontUrl: '', fontWeight: 700, italic: false, uppercase: false, letterSpacing: 0, lineHeight: 1.3 } },
  { name: 'Святковий', s: { fontFamily: 'Playfair Display', fontUrl: '', fontWeight: 600, italic: true, uppercase: false, letterSpacing: 0, lineHeight: 1.3 } },
  { name: 'Великий і чіткий', s: { fontFamily: 'Rubik', fontUrl: '', fontWeight: 800, italic: false, uppercase: true, letterSpacing: 1, lineHeight: 1.15 } }
];
const SYSTEM_FONTS = ['Arial', 'Segoe UI', 'Calibri', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Georgia', 'Times New Roman', 'Cambria', 'Palatino Linotype', 'Impact', 'Arial Black', 'Franklin Gothic Medium', 'Helvetica Neue', 'Avenir Next', 'Futura', 'Gill Sans', 'Optima', 'Noto Sans', 'Ubuntu'];

const FONT_CATS = [['sans', 'Без засічок'], ['display', 'Виразні'], ['serif', 'З засічками'], ['hand', 'Рукописні']];
const allScreenFonts = () => [{ name: 'Inter', cat: 'sans', min: 400, max: 700 }, ...(window.SCREEN_FONTS || [])];
let sysFontCache = null;
function installedSystemFonts() {
  if (sysFontCache) return sysFontCache;
  const c = document.createElement('canvas').getContext('2d'), probe = 'Слава Богу Mmwil 0123';
  const w = f => { c.font = `40px ${f}`; return c.measureText(probe).width; };
  const base = ['monospace', 'serif', 'sans-serif'].map(w);
  sysFontCache = SYSTEM_FONTS.filter(f => ['monospace', 'serif', 'sans-serif'].some((b, i) => w(`"${f}", ${b}`) !== base[i]));
  return sysFontCache;
}
function fontMeta(name) { return allScreenFonts().find(f => f.name === name) || null; }
export function chooseFont(name, url = '') {
  const st = style(); st.fontFamily = name; st.fontUrl = url;
  const m = fontMeta(name);
  if (m) st.fontWeight = Math.max(m.min, Math.min(m.max, st.fontWeight || 700));
  syncStyleInputs(); onStyleChange(); renderFontPick();
}
export function renderFontPick() {
  const box = $('fontPick'); if (!box) return;
  const st = style(), cur = st.fontFamily;
  const sample = 'Слава Тобі, Ісусе';
  const item = (name, note, url = '', del = '') => `<button class="fp${cur === name ? ' on' : ''}" data-f="${esc(name)}" data-u="${esc(url)}" title="${esc(name)}"><span class="fp-s" style="font-family:'${esc(name).replace(/'/g, '')}', sans-serif;font-weight:${Math.min(700, Math.max(400, st.fontWeight || 700))}">${sample}</span><span class="fp-n">${esc(name)}${note ? ' · ' + note : ''}</span>${del}</button>`;
  let h = '';
  for (const [cat, title] of FONT_CATS) {
    const list = allScreenFonts().filter(f => f.cat === cat);
    if (!list.length) continue;
    h += `<div class="fg">${title}</div>` + list.map(f => item(f.name, f.min === f.max ? '1 товщина' : '')).join('');
  }
  if (app.data.customFonts.length) h += `<div class="fg">Мої шрифти</div>` + app.data.customFonts.map(f => item(f.name, '', presUrl(f.file), `<span class="x" data-del="${esc(f.file)}" title="Прибрати шрифт">${icon('x')}</span>`)).join('');
  const sys = installedSystemFonts();
  if (sys.length) h += `<div class="fg">Встановлені на цьому комп’ютері</div>` + sys.map(f => item(f, '')).join('');
  box.innerHTML = h;
  // зареєструвати власні шрифти для прикладу в списку
  for (const f of app.data.customFonts) {
    if (!document.fonts || [...document.fonts].some(x => x.family.replace(/"/g, '') === f.name)) continue;
    try { const ff = new FontFace(f.name, `url("${presUrl(f.file)}")`, { weight: '1 1000' }); document.fonts.add(ff); ff.load().catch(() => {}); } catch {}
  }
  const on = box.querySelector('.fp.on'); if (on && !box._scrolled) { on.scrollIntoView({ block: 'center' }); box._scrolled = true; }
}
export async function addCustomFonts(paths) {
  const r = await api.addFonts(paths);
  if (!r || !r.length) return;
  for (const f of r) { let n = f.name, i = 2; while (app.data.customFonts.some(x => x.name === n) || fontMeta(n)) n = `${f.name} ${i++}`; app.data.customFonts.push({ name: n, file: f.file }); }
  save(true);
  const last = app.data.customFonts[app.data.customFonts.length - 1];
  chooseFont(last.name, presUrl(last.file));
  toast(r.length > 1 ? `Додано шрифтів: ${r.length}` : `Шрифт «${last.name}» додано`);
}
function removeCustomFont(file) {
  const f = app.data.customFonts.find(x => x.file === file); if (!f) return;
  app.data.customFonts = app.data.customFonts.filter(x => x.file !== file);
  if (style().fontFamily === f.name) chooseFont('Montserrat');
  save(true); api.deleteMedia(file).catch(() => {}); renderFontPick();
}
// великий живий перегляд у вікні «Вигляд на екрані»
let swSample = 'song';
export function showSample(name) { swSample = name; renderStyleWin(); }
const SW_SAMPLES = {
  song: { kind: 'song', text: 'В Тебе я нуждаюсь, Господь,\nКожен день і кожну мить', title: 'В Тебе я нуждаюсь' },
  bible: { kind: 'bible', text: '16 Бо так полюбив Бог світ, що дав Сина Свого Однородженого, щоб кожен, хто вірує в Нього, не загинув, але мав життя вічне.', ref: 'Івана 3:16' },
  long: { kind: 'song', text: 'Великий Бог, коли на світ поглянуть,\nЩо Ти створив Своїм всесильним словом,\nНа зорі ясні, на громи, що грянуть,\nНа все, що Ти вчинив з такою любов’ю,\nСпіває дух мій: Боже мій, мій Бог', title: 'Великий Бог' }
};
export function renderStyleWin() {
  if ($('styleModal').classList.contains('hidden')) return;
  let sl = SW_SAMPLES[swSample];
  if (swSample === 'current') sl = (app.sel >= 0 && app.slides[app.sel] && !app.slides[app.sel].media && app.slides[app.sel].kind !== 'countdown') ? composeSlide(Math.min(app.sel, app.selEnd), Math.max(app.sel, app.selEnd)) : (app.live.slide && !app.live.slide.media ? app.live.slide : SW_SAMPLES.song);
  SV.render($('swStage'), { mode: 'text', slide: sl, style: style() }, { width: app.outRes.width, height: app.outRes.height, scaleTo: $('swStage') });
  document.querySelectorAll('#swSample button').forEach(b => b.classList.toggle('on', b.dataset.v === swSample));
}
export function openStyleWin() {
  $('styleDrawer').classList.add('hidden');
  $('styleModal').classList.remove('hidden');
  $('fontPick')._scrolled = false;
  syncStyleInputs(); renderFontPick();
  requestAnimationFrame(renderStyleWin);
}
export function closeStyleWin() { $('styleModal').classList.add('hidden'); }
const WEIGHT_NAMES = { 100: 'Найтонший', 200: 'Дуже тонкий', 300: 'Тонкий', 400: 'Звичайний', 500: 'Середній', 600: 'Напівжирний', 700: 'Жирний', 800: 'Дуже жирний', 900: 'Найжирніший' };
export function bindStyle() {
  const mkPresets = (box, list) => {
    $(box).innerHTML = '';
    for (const p of list) {
      const b = document.createElement('button');
      b.innerHTML = p.s.bgColor ? `<span class="sw" style="background:${p.s.bgColor};box-shadow:inset 0 -5px 0 ${p.s.textColor}"></span>${p.name}` : `<span style="font-family:'${p.s.fontFamily}';font-weight:${p.s.fontWeight};font-style:${p.s.italic ? 'italic' : 'normal'};${p.s.uppercase ? 'text-transform:uppercase;' : ''}">${p.name}</span>`;
      b.onclick = guard(() => { Object.assign(style(), p.s); syncStyleInputs(); onStyleChange(); $('fontPick')._scrolled = false; renderFontPick(); });
      $(box).appendChild(b);
    }
  };
  mkPresets('presets', PRESETS); mkPresets('swPresets', PRESETS); mkPresets('swFontPresets', FONT_PRESETS);
  document.querySelectorAll('[id^="st-"]').forEach(el => {
    const key = el.id.slice(3);
    const handler = guard(() => {
      let v = el.type === 'checkbox' ? el.checked : el.value;
      if (el.type === 'range') v = parseFloat(v);
      style()[key] = v;
      updateRangeLabel(el);
      onStyleChange();
      if (key === 'fontWeight') renderFontPick();
    });
    el.addEventListener('input', handler);
    el.addEventListener('change', handler);
  });
  document.querySelectorAll('.seg[data-st]').forEach(seg => seg.addEventListener('click', e => {
    const b = e.target.closest('button[data-v]'); if (!b) return;
    style()[seg.dataset.st] = b.dataset.v; syncStyleInputs(); onStyleChange();
  }));
  $('swSample').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (b) showSample(b.dataset.v); });
  $('fontPick').addEventListener('click', e => {
    const del = e.target.closest('[data-del]');
    if (del) { e.stopPropagation(); removeCustomFont(del.dataset.del); return; }
    const b = e.target.closest('.fp'); if (b) chooseFont(b.dataset.f, b.dataset.u);
  });
  $('btnAddFont').onclick = guard(() => addCustomFonts());
  $('set-maxLines').onchange = guard(e => { app.data.settings.maxLines = +e.target.value; save(); if (app.current) loadItem(app.current, { sel: app.sel, selEnd: app.selEnd, planPos: app.planPos }); });
  const pickBg = guard(async () => { try { const img = await pickBackground(); if (img) { style().bgImage = img; syncStyleInputs(); onStyleChange(); toast('Фото встановлено'); } } catch (e) { toast('Не вдалося відкрити фото: ' + e.message, { err: true }); } });
  $('btnBgImg').onclick = pickBg; $('btnBgImg2').onclick = pickBg;
  $('btnBgClear').onclick = () => { style().bgImage = ''; syncStyleInputs(); onStyleChange(); };
  const resize = k => { const st = style(); st.fontSize = Math.max(30, Math.min(200, Math.round(st.fontSize * k))); st.bibleFontSize = Math.max(30, Math.min(200, Math.round(st.bibleFontSize * k))); syncStyleInputs(); onStyleChange(); };
  $('btnSizeUp').onclick = () => resize(1.1);
  $('btnSizeDown').onclick = () => resize(1 / 1.1);
  $('set-instant').onchange = e => { app.data.settings.instant = e.target.checked; save(); renderSlides(); };
  $('btnStyleMore').onclick = openStyleWin;
  $('btnOpenStyleWin').onclick = openStyleWin;
  $('btnStyleWinClose').onclick = closeStyleWin;
  $('styleModal').addEventListener('mousedown', e => { if (e.target === $('styleModal')) closeStyleWin(); });
  $('btnStyleClose').onclick = () => $('styleDrawer').classList.add('hidden');
  $('btnStyleReset').onclick = guard(async () => { if (await confirmAsk('Скинути вигляд?', 'Шрифт, кольори, розміри й інтервали повернуться до стандартних.', 'Скинути')) { app.data.settings.style = { ...SV.DEFAULT_STYLE }; syncStyleInputs(); onStyleChange(); renderFontPick(); } });
  syncStyleInputs();
}
function updateRangeLabel(el) {
  if (el.type !== 'range') return;
  const span = el.parentElement.querySelector('span');
  if (!span) return;
  const v = +el.value, f = el.dataset.fmt;
  span.textContent = f === 'weight' ? (WEIGHT_NAMES[v] || v)
    : f === 'pct' ? v + '%'
    : f === 'x' ? '×' + v.toFixed(2)
    : f === 'ls' ? (v > 0 ? '+' : '') + v
    : f === 'off' ? (v ? v : 'немає')
    : f === 'offpct' ? (v ? v + '%' : 'немає')
    : f === 'dim' ? Math.round(v * 100) + '%'
    : f === 'sat' ? (v === 0 ? 'ч/б' : v + '%')
    : el.step && el.step < 1 ? v.toFixed(2) : String(v);
}
export function syncStyleInputs() {
  const st = style();
  document.querySelectorAll('[id^="st-"]').forEach(el => {
    const key = el.id.slice(3);
    if (el.type === 'checkbox') el.checked = !!st[key]; else el.value = st[key];
    updateRangeLabel(el);
  });
  document.querySelectorAll('.seg[data-st]').forEach(seg => seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', st[seg.dataset.st] === b.dataset.v)));
  const m = fontMeta(st.fontFamily), w = $('st-fontWeight');
  if (w) { w.min = m ? Math.floor(m.min / 100) * 100 : 100; w.max = m ? Math.ceil(Math.min(900, m.max) / 100) * 100 : 900; w.disabled = !!(m && m.min === m.max); }
  for (const id of ['st-bgDim', 'st-bgDimColor', 'st-bgBlur', 'st-bgSaturate']) $(id).disabled = !st.bgImage;
  $('bgPhotoNote').classList.toggle('hidden', !!st.bgImage);
  $('set-maxLines').value = String(app.data.settings.maxLines || 0);
  $('set-instant').checked = !!app.data.settings.instant;
}
let styleTimer = null;
export function onStyleChange() {
  renderMonitors();
  renderStyleWin();
  clearTimeout(styleTimer);
  styleTimer = setTimeout(() => { api.live({ mode: mode(), slide: app.live.slide, style: style() }); save(); }, 60);
}
