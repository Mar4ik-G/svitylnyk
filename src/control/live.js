// Ефір: що йде на телевізор, «Далі»/«Назад», сховати, вимкнути, віконця «Перегляд» і «На екрані».
import { app, itemKey, mode, style } from './state.js';
import { $, on } from './util.js';
import { reportError } from './errors.js';
import { pushSession } from './saving.js';
import { toast } from './dialogs.js';
import { composeSlide, fromGap, isGap, skipGaps } from './items.js';
import { renderSlides, scrollToSel } from './slides.js';
import { activePlan, openPlanItem, renderPlans } from './plans.js';
import { addHistory } from './history.js';
import { renderMediaList } from './media.js';
import { renderVideoBar } from './video.js';
import { renderPhotoTools } from './photo-tools.js';
import { liveSpecial, loopStep } from './special.js';
import { renderPresList } from './pres.js';
import { nextShown } from './pres-slides.js';
import { pushRemote } from './phone.js';
import { syncClicker } from './clicker.js';
import { statRecord } from './stats.js';

export function sendLive() {
  // нотатка для проповідника на екран не йде
  const outSlide = app.live.slide && app.live.slide.note ? (({ note, ...rest }) => rest)(app.live.slide) : app.live.slide;
  try { api.live({ mode: mode(), slide: outSlide, style: style() }); } catch (e) { reportError(e); }
  renderMonitors();
  $('btnClear').classList.toggle('on', app.hidden);
  $('btnClear').innerHTML = app.hidden ? icon('eye') + 'Показати знову<kbd>Esc</kbd>' : icon('eye-off') + 'Сховати<kbd>Esc</kbd>';
  $('btnBlack').classList.toggle('on', app.black);
  $('btnBlack').innerHTML = app.black ? icon('sun') + 'Увімкнути екран<kbd>B</kbd>' : icon('power') + 'Вимкнути екран<kbd>B</kbd>';
  renderVideoBar();
  syncClicker();
  pushSession();
  pushRemote();
}
export function goLive(a, z) {
  if (!app.current || a == null || a < 0 || !app.slides[a]) { toast('Клацніть слайд, який треба показати'); return; }
  if (z == null || z < 0 || !app.slides[z]) z = a;
  if (a > z) [a, z] = [z, a];
  if (isGap(app.slides[a])) {
    const k = fromGap(a);
    if (k >= app.slides.length) { toast('У цьому перекладі цього вірша немає — оберіть інший переклад', { err: true }); return; }
    if (k > z) toast(`Вірша ${app.slides[a].verse} у цьому перекладі немає — показую ${app.slides[k].verse}`);
    else if (k < a) toast(`У цьому перекладі вірш ${app.slides[a].verse} об’єднано з віршем ${app.slides[k].verse} — показую його`);
    a = k; z = Math.max(z, k);
  }
  z = Math.max(a, skipGaps(app.slides, z, -1));
  if (app.slides[a].missing) { toast('Файл цього елемента не знайдено. Видаліть його й додайте заново.', { err: true }); return; }
  if (app.slides[a].mediaId) z = a;
  const key = itemKey(app.current);
  const changedItem = app.live.key !== key;
  app.live = { key, index: a, end: z, slide: composeSlide(a, z), label: app.currentTitle, item: { ...app.current } };
  app.hidden = false; app.black = false;
  // у перегляді — наступний слайд, щоб було видно, що далі
  { const nx = app.current.type === 'pres' ? nextShown(app.slides, z + 1, 1) : skipGaps(app.slides, z + 1, 1); if (nx < app.slides.length) app.sel = app.selEnd = nx; else app.sel = app.selEnd = -1; }
  if (app.current.type === 'pres' && app.slides[a].bref) { try { const s0 = app.slides[a]; statRecord(app.data.stats, { type: 'bible', ...s0.bref }, s0.verse, s0.v2 || s0.verse, Date.now(), s0.ref); } catch (e) { console.warn('stats', e); } }
  app.selAuto = app.sel >= 0;
  if ((changedItem || app.current.type === 'bible') && app.current.type !== 'media' && app.current.type !== 'pres') addHistory(app.current, a, z);
  if (app.current.type === 'media') renderMediaList();
  if (app.current.type === 'pres') renderPresList();
  sendLive();
  renderSlides();
  if ($('pane-plan').classList.contains('active')) renderPlans();
  scrollToSel();
}
// Enter: показати підсвічене (напр. після «Ів 3:16»), інакше — повернути поточний / перший слайд
export function showTarget() {
  if (!app.current) return;
  if (app.sel >= 0) return goLive(Math.min(app.sel, app.selEnd), Math.max(app.sel, app.selEnd));
  if (app.live.key === itemKey(app.current)) return goLive(app.live.index, app.live.end);
  const f = app.current.type === 'pres' ? Math.max(0, Math.min(app.slides.length - 1, nextShown(app.slides, 0, 1))) : 0;
  goLive(f, f);
}
export function step(dir) {
  if (liveSpecial('loop') && !app.hidden && !app.black) { loopStep(dir); return; }
  if (!app.current || !app.slides.length) return;
  const key = itemKey(app.current);
  if (app.live.key !== key || app.hidden || app.black) {
    // цей пункт ще не на екрані — стрілки рухають вибір у перегляді
    let n = Math.max(0, Math.min(app.slides.length - 1, (app.sel < 0 ? -1 : app.sel) + dir));
    if (app.current.type === 'pres') { const k = nextShown(app.slides, n, dir); if (k >= 0 && k < app.slides.length) n = k; }
    else if (isGap(app.slides[n])) { const k = skipGaps(app.slides, n, dir); if (!app.slides[k]) return; n = k; }
    app.sel = app.selEnd = n; app.selAuto = false; renderSlides(); renderMonitors(); scrollToSel();
    return;
  }
  const span = app.live.end - app.live.index;
  const len = app.current.type === 'bible' ? span + 1 : 1;
  // порожні вірші пропускаємо; назад — рахуємо від останнього вірша з текстом, щоб нічого не загубити
  let a = dir > 0 ? skipGaps(app.slides, app.live.end + 1, 1) : skipGaps(app.slides, app.live.index - 1, -1) + 1 - len;
  if (app.current.type === 'pres') a = nextShown(app.slides, a, dir);
  if (a < 0) { toast('Це перший слайд'); return; }
  if (a >= app.slides.length) {
    const p = activePlan();
    if (app.planPos >= 0 && p && app.planPos + 1 < p.items.length) toast(`Кінець. Далі в плані: «${p.items[app.planPos + 1].title}»`, { action: 'Відкрити', onAction: () => openPlanItem(app.planPos + 1) });
    else toast('Це останній слайд');
    return;
  }
  const z = Math.min(a + (app.current.type === 'bible' ? span : 0), app.slides.length - 1);
  goLive(a, z);
}
export function toggleHidden() { app.hidden = !app.hidden; if (!app.hidden) app.black = false; sendLive(); renderSlides(); }
export function toggleBlack() { app.black = !app.black; sendLive(); renderSlides(); }

export function renderMonitors() {
  if (!app.data) return;
  const ps = composeSlide(app.sel, app.selEnd);
  SV.render($('monPrevInner'), { mode: 'text', slide: ps, style: style() }, { width: app.outRes.width, height: app.outRes.height, scaleTo: $('monPrevInner') });
  $('prevLabel').textContent = ps ? (ps.ref || ps.label || '') : 'клацніть слайд';
  $('btnGoLive').disabled = !ps;
  SV.render($('monLiveInner'), { mode: mode(), slide: app.live.slide, style: style() }, { width: app.outRes.width, height: app.outRes.height, scaleTo: $('monLiveInner') });
  let specialLbl = '';
  if (app.live.slide && app.live.slide.loop) specialLbl = `Слайд-шоу · ${SV.loopIndex(app.live.slide.loop) + 1} з ${app.live.slide.loop.items.length}`;
  if (app.live.slide && app.live.slide.countdown) { const f = SV.frameOf(app.live.slide); specialLbl = f && f.countdownTime ? `Відлік · ${f.countdownTime}` : 'Відлік завершено'; }
  $('liveLabel').textContent = app.black ? 'екран вимкнено' : app.hidden ? 'сховано' : specialLbl || (app.live.slide ? (app.live.slide.ref || (app.live.slide.mediaId ? `${app.live.slide.label} · ${app.live.slide.text}` : `${app.live.label}${app.live.slide.label ? ' · ' + app.live.slide.label : ''}`)) : 'порожньо');
  $('liveBadge').classList.toggle('off', mode() !== 'text');
  $('sizeVal').textContent = Math.round(style().fontSize / 90 * 100) + '%';
  renderPhotoTools();
}
export function bindLive() {
  on('btnGoLive', 'onclick', () => showTarget());
  on('btnNext', 'onclick', () => step(1));
  on('btnPrev', 'onclick', () => step(-1));
  on('btnClear', 'onclick', toggleHidden);
  on('btnBlack', 'onclick', toggleBlack);
}
