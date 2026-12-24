// Клікер: гортає презентацію, навіть коли оператор відкрив інше.
import { app, itemKey } from './state.js';
import { $, on } from './util.js';
import { save } from './saving.js';
import { toast } from './dialogs.js';
import { renderSlides } from './slides.js';
import { goLive, sendLive, step } from './live.js';
import { liveSpecial } from './special.js';
import { renderPresList } from './pres.js';
import { nextShown, presList } from './pres-slides.js';
import { statRecord } from './stats.js';

let clickerState = false;
export function syncClicker() {
  const want = app.data.settings.clickerGlobal !== false && !!(app.live.key && app.live.key.startsWith('pres:'));
  if (want === clickerState) return;
  clickerState = want;
  try { api.clickerGlobal(want).catch(() => {}); } catch {}
}
// «Далі/Назад» з клікера: якщо на екрані презентація, гортаємо саме її, навіть коли оператор уже відкрив іншу пісню
export function clickerStep(dir) {
  const p = app.live.key && app.live.key.startsWith('pres:') && !liveSpecial('loop') ? app.data.presentations.find(x => 'pres:' + x.id === app.live.key) : null;
  if (p && !(app.current && itemKey(app.current) === app.live.key)) {
    if (app.black || app.hidden) { app.black = false; app.hidden = false; sendLive(); return; }
    const L = presList(p), a = nextShown(L, app.live.index + dir, dir);
    if (a < 0) { toast('Це перший слайд'); return; }
    if (a >= L.length) { toast('Це останній слайд презентації'); return; }
    const s0 = L[a];
    app.live = { ...app.live, index: a, end: a, slide: { ...s0, media: s0.media ? { ...s0.media } : undefined } };
    if (s0.bref) { try { statRecord(app.data.stats, { type: 'bible', ...s0.bref }, s0.verse, s0.v2 || s0.verse, Date.now(), s0.ref); } catch {} }
    sendLive(); renderPresList();
    return;
  }
  if (p && (app.black || app.hidden)) { app.black = false; app.hidden = false; sendLive(); renderSlides(); return; }
  step(dir);
  if (app.current && app.current.type === 'pres') renderPresList();
}
// кнопка запуску на клікері (F5): показати поточний слайд або повернути екран
export function clickerStart() {
  if (app.black || app.hidden) { app.black = false; app.hidden = false; sendLive(); renderSlides(); return; }
  if (app.current && app.live.key !== itemKey(app.current)) { const i = app.sel >= 0 ? Math.min(app.sel, app.selEnd) : app.current.type === 'pres' ? Math.max(0, nextShown(app.slides, 0, 1)) : 0; goLive(i, app.current.type === 'bible' ? Math.max(app.sel, app.selEnd) : i); }
}
export function bindClicker() {
  $('clickerGlobal').checked = app.data.settings.clickerGlobal !== false;
  on('clickerGlobal', 'onchange', e => { app.data.settings.clickerGlobal = e.target.checked; save(); syncClicker(); });
}
