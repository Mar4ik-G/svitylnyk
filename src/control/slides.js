// Список слайдів посередині: картки, вибір, перестановка.
import { app, itemKey, mode } from './state.js';
import { $, esc, fmtDur } from './util.js';
import { guard } from './errors.js';
import { save } from './saving.js';
import { toast } from './dialogs.js';
import { chapMatches } from './bible-search.js';
import { fixSelGap, loadItem } from './items.js';
import { goLive, renderMonitors } from './live.js';
import { renderMediaList, thumbImg } from './media.js';
import { renderLoopBox } from './special.js';
import { editPresNote, presRefresh, removePresInsert, togglePresSkip } from './pres-slides.js';
import { openBiblePick } from './bible-pick.js';
import { pushRemote } from './phone.js';

export function secClass(label) {
  const l = (label || '').toLowerCase();
  if (/пред|перед|pre/.test(l)) return 'sec-pre';
  if (/припев|приспів|chorus|refrain/.test(l)) return 'sec-chorus';
  if (/бридж|брідж|мост|міст|bridge/.test(l)) return 'sec-bridge';
  return '';
}
function welcomeHTML() {
  return `<div class="welcome"><h3>Що показати на екрані?</h3>
    <div class="stp"><div class="num">1</div><div>Оберіть <b>пісню</b> зліва, відкрийте вкладку <b>Біблія</b> або <b>Текст</b>.</div></div>
    <div class="stp"><div class="num">2</div><div>Тут з’являться слайди одним списком.</div></div>
    <div class="stp"><div class="num">3</div><div><b>Клацніть слайд</b> — він з’явиться в «Перегляді». Червона кнопка, <kbd>Enter</kbd> або подвійний клік — і його побачать люди.</div></div>
    <div class="stp"><div class="num">4</div><div>Далі натискайте <kbd>${icon('arrow-right')}</kbd> або <kbd>Пробіл</kbd>.</div></div></div>`;
}
async function presCardAction(act, s) {
  const p = app.current && app.current.type === 'pres' && app.data.presentations.find(x => x.id === app.current.id); if (!p) return;
  if (act === 'skip') return togglePresSkip(p, s.uid);
  if (act === 'add') return openBiblePick(p, { afterTok: s.uid });
  if (act === 'edit') return openBiblePick(p, { editId: s.insId });
  if (act === 'del') return removePresInsert(p, s.insId);
  if (act === 'note') return editPresNote(p, s);
}
// Кліки й «Далі» міняють лише позначки «на екрані» й «у перегляді»; картки малюємо знову, тільки коли змінився сам список
let drawn = { slides: null, key: '' };
function markSlides(cards) {
  const isLive = app.live.key === itemKey(app.current) && mode() !== 'black';
  const a = Math.min(app.sel, app.selEnd), z = Math.max(app.sel, app.selEnd);
  const found = chapMatches.key && chapMatches.key === itemKey(app.current) ? chapMatches.set : null;
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i].classList, live = isLive && i >= app.live.index && i <= app.live.end;
    c.toggle('live', live);
    c.toggle('target', !live && app.sel >= 0 && i >= a && i <= z);
    c.toggle('match', !!found && found.has(i));
  }
}
export function renderSlides(rebuild = false) {
  const box = $('slides'), key = itemKey(app.current) + (app.data.settings.instant ? '|instant' : '');
  if (!rebuild && app.current && app.slides.length && drawn.slides === app.slides && drawn.key === key) return markSlides(box.children);
  drawn = { slides: app.slides, key };
  const keepScroll = box.dataset.key === itemKey(app.current) ? box.scrollTop : null;   // той самий пункт — не зсуваємо список
  box.dataset.key = itemKey(app.current) || '';
  box.className = 'slides' + (app.current && app.current.type === 'bible' ? ' bible' : app.current && app.current.type === 'media' ? ' media' : app.current && app.current.type === 'pres' ? ' pres' : '');
  box.innerHTML = '';
  if (!app.current) { box.innerHTML = welcomeHTML(); return; }
  if (!app.slides.length) { box.innerHTML = app.current.type === 'media' ? '<div class="welcome"><h3>Медіа поки порожнє</h3>Додайте фото чи відео кнопкою зліва або просто перетягніть файли у вікно.</div>' : '<div class="welcome"><h3>Тут ще немає тексту</h3>Натисніть «Редагувати» вгорі, щоб додати слова.</div>'; return; }
  const frag = document.createDocumentFragment();
  app.slides.forEach((s, i) => {
    const d = document.createElement('div');
    d.className = 'slide ' + secClass(s.section);
    if (s.missing) d.classList.add('missing');
    if (app.current.type === 'pres') {
      const noteBtn = `<button class="pa${s.note ? ' on' : ''}" data-act="note" title="${s.note ? 'Нотатка для проповідника: ' + esc(s.note.slice(0, 120)) : 'Додати нотатку для проповідника (видно лише на планшеті, не на екрані)'}">${icon('message')}</button>`;
      const eye = `<button class="pa" data-act="skip" title="${s.skip ? 'Знову показувати цей слайд' : 'Сховати: «Далі» й клікер пропустять цей слайд'}">${icon(s.skip ? 'eye' : 'eye-off')}</button>`;
      if (s.insId) {
        d.classList.add('bins');
        d.innerHTML = `<div class="sn">${icon('book')}</div><div class="pth bth"><div class="br">${esc(s.label)}</div><div class="bt">${esc(s.text)}</div></div>`
          + `<div class="pacts">${eye}${noteBtn}<button class="pa" data-act="edit" title="Змінити місце">${icon('edit')}</button><button class="pa" data-act="del" title="Прибрати ${s.insN > 1 ? 'все місце ' + esc(s.insRef || '') : 'це місце'} з презентації">${icon('trash')}</button></div>`;
      } else {
        d.innerHTML = `<div class="sn">${s.num || s.page + 1}</div><div class="pth"><img loading="lazy" src="${s.thumb}" alt=""></div>`
          + `<div class="pacts">${eye}${noteBtn}<button class="pa add" data-act="add" title="Вставити місце з Біблії після цього слайда">${icon('book')}<b>+</b></button></div>`;
      }
      if (s.note) d.insertAdjacentHTML('beforeend', `<div class="noteb" title="${esc(s.note)}">${icon('message')}${esc(s.note.split('\n')[0].slice(0, 60))}</div>`);
      if (s.skip) { d.classList.add('skipped'); d.insertAdjacentHTML('beforeend', `<div class="skipb">${icon('eye-off')}схований</div>`); }
    } else if (app.current.type === 'media') {
      const m = app.data.media.find(x => x.id === s.mediaId) || {};
      const th = m.kind === 'text' ? `<div class="mth text">${esc((m.text || '').slice(0, 90))}</div>`
        : `<div class="mth">${m.thumb ? thumbImg(m) : icon(m.kind === 'video' ? 'video' : 'image')}${m.kind === 'video' && m.duration ? `<span class="vb">${fmtDur(m.duration)}</span>` : ''}</div>`;
      d.innerHTML = `<div class="sn">${i + 1}</div>${th}<div class="body"><div class="lbl">${esc(s.label)}</div><div class="txt">${esc(m.missing ? s.text + ' — файл не знайдено' : s.text)}</div></div>`;
    } else if (app.current.type === 'bible') d.innerHTML = `<div class="lbl"><span>${esc(s.label || '')}</span></div><div class="txt">${esc(s.text)}</div>`;
    else d.innerHTML = `<div class="sn" title="${i < 9 ? 'Клавіша ' + (i + 1) + ' — одразу на екран' : ''}">${i + 1}</div><div class="body">${s.label ? `<div class="lbl"><span>${esc(s.label)}</span></div>` : ''}<div class="txt">${esc(s.text)}</div></div>`;
    const instant = !!app.data.settings.instant;
    d.title = (instant ? 'Клік — одразу на екран' : 'Клік — у перегляд. Подвійний клік або Enter — на екран') + (app.current.type === 'bible' && !instant ? '. Shift+клік — кілька віршів' : '') + (canReorder() ? '. Перетягніть, щоб переставити (або Alt+← / Alt+→)' : '');
    d.onclick = guard(async e => {
      const act = e.target.closest('[data-act]');
      if (act) { e.stopPropagation(); return presCardAction(act.dataset.act, s); }
      if (e.shiftKey && app.current.type === 'bible' && app.sel >= 0) app.selEnd = i;
      else { app.sel = app.selEnd = i; fixSelGap(); }
      app.selAuto = false;
      if (instant && !e.shiftKey) goLive(i, i);
      else { renderSlides(); renderMonitors(); }
    });
    d.ondblclick = guard(e => { if (e.target.closest('[data-act]')) return; goLive(i, i); });
    if (canReorder()) bindSlideDrag(d, i);
    frag.appendChild(d);
  });
  box.appendChild(frag);
  markSlides(box.children);
  if (keepScroll != null) box.scrollTop = keepScroll;
}
// Перетягніть картку слайда на інше місце, або виберіть слайд і натисніть Alt+← / Alt+→.
export const canReorder = () => !!app.current && (app.current.type === 'pres' || app.current.type === 'media');
let slideDrag = null;   // { from }
function bindSlideDrag(d, i) {
  d.draggable = true;
  d.ondragstart = e => { slideDrag = { from: i }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-slide', String(i)); d.classList.add('dragging'); };
  d.ondragend = () => { slideDrag = null; d.classList.remove('dragging'); document.querySelectorAll('#slides .slide.drop-before, #slides .slide.drop-after').forEach(x => x.classList.remove('drop-before', 'drop-after')); };
  const side = e => { const r = d.getBoundingClientRect(); return (r.width > r.height * 1.6 ? e.clientY > r.top + r.height / 2 : e.clientX > r.left + r.width / 2) ? 'after' : 'before'; };
  d.ondragover = e => {
    if (!slideDrag || ![...e.dataTransfer.types].includes('text/x-slide')) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    const sd = side(e); d.classList.toggle('drop-before', sd === 'before'); d.classList.toggle('drop-after', sd === 'after');
  };
  d.ondragleave = () => d.classList.remove('drop-before', 'drop-after');
  d.ondrop = guard(async e => {
    if (!slideDrag) return;
    e.preventDefault(); e.stopPropagation();
    const from = slideDrag.from, sd = side(e); slideDrag = null;
    d.classList.remove('drop-before', 'drop-after');
    await moveSlide(from, i, sd);
  });
}
// перенести слайд from перед/після слайда to (індекси в поточному списку)
export async function moveSlide(from, to, sd) {
  if (!canReorder() || from === to || !app.slides[from] || !app.slides[to]) return false;
  if (app.current.type === 'media') {
    const id = app.slides[from].mediaId, tid = app.slides[to].mediaId;
    const prev = app.data.media.slice();
    const m = app.data.media.find(x => x.id === id); if (!m) return false;
    app.data.media = app.data.media.filter(x => x.id !== id);
    let k = app.data.media.findIndex(x => x.id === tid); if (k < 0) k = app.data.media.length; else if (sd === 'after') k++;
    app.data.media.splice(k, 0, m);
    if (app.data.media.every((x, j) => x === prev[j])) return false;
    await afterMediaMove(id);
    toast('Порядок змінено', { action: 'Скасувати', onAction: guard(async () => { app.data.media = prev; await afterMediaMove(id); }) });
    return true;
  }
  const p = app.data.presentations.find(x => x.id === app.current.id); if (!p) return false;
  const tok = PresOrder.tokenOf(app.slides[from]), target = PresOrder.tokenOf(app.slides[to]);
  if (tok === target) return false;
  const prev = PresOrder.ensure(p).slice();
  const ok = sd === 'after' ? PresOrder.moveAfter(p, tok, target) : PresOrder.moveBefore(p, tok, target);
  if (!ok) return false;
  save(); await presRefresh(p, tok);
  toast('Слайд переставлено', { action: 'Скасувати', onAction: guard(async () => { p.order = prev; PresOrder.syncAfter(p); save(); await presRefresh(p, tok); }) });
  return true;
}
// Alt+← / Alt+→: вибраний слайд на одне місце назад / вперед
export async function stepSlide(dir) {
  if (!canReorder() || app.sel < 0 || !app.slides[app.sel]) return false;
  if (app.current.type === 'media') {
    const j = app.sel + dir; if (j < 0 || j >= app.slides.length) return false;
    return moveSlide(app.sel, j, dir > 0 ? 'after' : 'before');
  }
  const p = app.data.presentations.find(x => x.id === app.current.id); if (!p) return false;
  const tok = PresOrder.tokenOf(app.slides[app.sel]);
  if (!PresOrder.step(p, tok, dir)) return false;
  save(); await presRefresh(p, tok);
  return true;
}
async function afterMediaMove(id) {
  save(true);
  // слайд, що зараз на екрані, лишається тим самим — оновлюємо лише його номер у списку
  if (app.live.key === 'media' && app.live.slide && app.live.slide.mediaId) {
    const k = app.data.media.findIndex(x => x.id === app.live.slide.mediaId);
    if (k >= 0) app.live = { ...app.live, index: k, end: k };
  }
  renderMediaList(); renderLoopBox();
  if (app.current && app.current.type === 'media') await loadItem(app.current, { sel: Math.max(0, app.data.media.findIndex(x => x.id === id)) });
  pushRemote();
}
// прокручуємо лише тоді, коли потрібний слайд не видно — щоб список не «тікав» з-під мишки
export function scrollToSel() {
  requestAnimationFrame(() => {
    const box = $('slides');
    const el = box.querySelector('.slide.target') || box.querySelector('.slide.live');
    if (!el) return;
    const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (r.top >= b.top && r.bottom <= b.bottom) return;
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}
