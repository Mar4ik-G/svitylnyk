// Профілі проповідників: ім'я і переклад, з якого він читає. Вибрали проповідника у вкладці «Біблія» —
// показ і пошук ідуть у його перекладі. data.preachers: [{ id, name, bibleId }], settings.preacherId — хто проповідує зараз.
import { app } from './state.js';
import { $, esc, on, uid } from './util.js';
import { guard } from './errors.js';
import { save } from './saving.js';
import { confirmAsk, toast } from './dialogs.js';
import { setBible } from './bible.js';

const ADD = '__add';
const bibleOf = id => app.bibleList.find(b => b.id === id);
const byName = (a, b) => a.name.localeCompare(b.name, 'uk');
export const activePreacher = () => app.data.preachers.find(p => p.id === app.data.settings.preacherId) || null;
const bibleOptions = cur => (bibleOf(cur) ? '' : '<option value="" selected>— переклад не знайдено —</option>') + app.bibleList.map(b => `<option value="${esc(b.id)}"${b.id === cur ? ' selected' : ''}>${esc(b.name)}</option>`).join('');

/** Вибір проповідника вгорі вкладки й рядок, який пояснює, що з цього випливає. */
export function renderPreachers() {
  const p = activePreacher(), list = [...app.data.preachers].sort(byName);
  $('preacherSel').innerHTML = '<option value="">— без профілю —</option>'
    + list.map(x => `<option value="${x.id}">${esc(x.name)} · ${esc((bibleOf(x.bibleId) || { name: 'переклад не знайдено' }).name)}</option>`).join('')
    + `<option value="${ADD}">+ Додати проповідника…</option>`;
  $('preacherSel').value = p ? p.id : '';
  const other = p && p.bibleId !== app.data.settings.bibleId, own = p && bibleOf(p.bibleId);
  $('preacherNote').classList.toggle('hidden', !other);
  if (!other) return;
  $('preacherNoteText').textContent = own ? `У профілі «${p.name}» інший переклад: ${own.name}.` : `Перекладу з профілю «${p.name}» у програмі немає. Додайте його кнопкою «+» або запам’ятайте цей.`;
  $('btnPreacherBack').classList.toggle('hidden', !own);
}
export async function choosePreacher(id) {
  const p = app.data.preachers.find(x => x.id === id) || null;
  app.data.settings.preacherId = p ? p.id : ''; save();
  if (p && bibleOf(p.bibleId)) { await setBible(p.bibleId); toast(`${p.name}: ${bibleOf(p.bibleId).name}`); }
  renderPreachers();
}

// ---- вікно з профілями ----
function renderList() {
  const list = [...app.data.preachers].sort(byName);
  $('preachList').innerHTML = list.map(p => `<li data-id="${p.id}"><input type="text" maxlength="80" value="${esc(p.name)}" aria-label="Ім’я проповідника"><select aria-label="Переклад">${bibleOptions(p.bibleId)}</select><button class="icon-btn" title="Видалити профіль">${icon('trash')}</button></li>`).join('')
    || '<li class="empty-li">Ще немає жодного профілю.</li>';
}
export function openPreachers() {
  renderList();
  $('preachName').value = ''; $('preachName').classList.remove('invalid');
  $('preachBible').innerHTML = bibleOptions(app.data.settings.bibleId);
  $('preachModal').classList.remove('hidden');
  setTimeout(() => $('preachName').focus(), 30);
}
export function closePreachers() { $('preachModal').classList.add('hidden'); renderPreachers(); }
export async function addPreacher() {
  const name = $('preachName').value.trim(), bibleId = $('preachBible').value;
  $('preachName').classList.toggle('invalid', !name);
  if (!name) { $('preachName').focus(); return; }
  if (app.data.preachers.some(p => p.name.toLowerCase() === name.toLowerCase())) { $('preachName').classList.add('invalid'); toast(`Профіль «${name}» уже є — змініть переклад у списку`, { err: true }); return; }
  const p = { id: uid(), name, bibleId };
  app.data.preachers.push(p);
  closePreachers();
  await choosePreacher(p.id);   // щойно доданого одразу й вибираємо
}
export function bindPreachers() {
  on('preacherSel', 'onchange', e => {
    e.target.blur();   // стрілки далі гортають слайди, а не список
    if (e.target.value !== ADD) return choosePreacher(e.target.value);
    renderPreachers(); openPreachers();
  });
  on('btnPreachers', 'onclick', openPreachers);
  on('btnPreacherBack', 'onclick', () => choosePreacher(app.data.settings.preacherId));
  on('btnPreacherKeep', 'onclick', () => { const p = activePreacher(); if (!p) return; p.bibleId = app.data.settings.bibleId; save(); renderPreachers(); toast(`Запам’ятав переклад для «${p.name}»`); });
  on('btnPreachClose', 'onclick', closePreachers);
  on('btnPreachAdd', 'onclick', addPreacher);
  on('preachName', 'onkeydown', e => { if (e.key === 'Enter') { e.preventDefault(); return addPreacher(); } });
  on('preachName', 'oninput', e => e.target.classList.remove('invalid'));
  $('preachModal').addEventListener('mousedown', e => { if (e.target === $('preachModal')) closePreachers(); });
  const rowOf = e => app.data.preachers.find(p => p.id === (e.target.closest('li[data-id]') || { dataset: {} }).dataset.id);
  $('preachList').addEventListener('change', guard(async e => {
    const p = rowOf(e); if (!p) return;
    if (e.target.tagName === 'INPUT') { const n = e.target.value.trim(); if (n) p.name = n; else e.target.value = p.name; }
    else if (e.target.value) p.bibleId = e.target.value;
    save();
    if (p === activePreacher() && bibleOf(p.bibleId) && p.bibleId !== app.data.settings.bibleId) await setBible(p.bibleId);
    renderPreachers();
  }));
  $('preachList').addEventListener('click', guard(async e => {
    const p = e.target.closest('button') && rowOf(e); if (!p) return;
    if (!(await confirmAsk(`Видалити профіль «${p.name}»?`, 'Переклад залишиться у програмі.', 'Видалити'))) return;
    app.data.preachers = app.data.preachers.filter(x => x !== p);
    if (app.data.settings.preacherId === p.id) app.data.settings.preacherId = '';
    save(); renderList(); renderPreachers();
  }));
  renderPreachers();
}
