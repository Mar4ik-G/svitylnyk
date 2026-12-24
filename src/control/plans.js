// План служіння.
import { app, itemKey, textTitle } from './state.js';
import { $, esc, on, uid } from './util.js';
import { guard } from './errors.js';
import { save } from './saving.js';
import { ask, confirmAsk, toast } from './dialogs.js';
import { getBible } from './bible.js';
import { loadItem } from './items.js';

export function activePlan() { return app.data.plans.find(p => p.id === app.data.settings.activePlan) || null; }
export function renderPlans() {
  const s = $('planSel'); s.innerHTML = '';
  if (!app.data.plans.length) s.innerHTML = '<option value="">— ще немає планів —</option>';
  for (const p of app.data.plans) {
    const o = document.createElement('option'); o.value = p.id; o.textContent = p.name;
    if (p.id === app.data.settings.activePlan) o.selected = true;
    s.appendChild(o);
  }
  const plan = activePlan();
  $('btnRenamePlan').disabled = $('btnDelPlan').disabled = !plan;
  const ul = $('planList'); ul.innerHTML = '';
  if (!plan) { ul.innerHTML = '<li class="empty-li">Створіть план кнопкою «Новий», потім відкрийте пісню чи вірш і натисніть «В план» над слайдами.</li>'; return; }
  if (!plan.items.length) { ul.innerHTML = '<li class="empty-li">План порожній. Відкрийте пісню або вірш і натисніть «В план» над слайдами.</li>'; }
  plan.items.forEach((it, i) => {
    const li = document.createElement('li');
    li.draggable = true;
    if (i === app.planPos) li.classList.add('active');
    if (app.live.item && itemKey(app.live.item) === itemKey(it)) li.classList.add('playing');
    li.innerHTML = `<span class="ic">${icon(it.type === 'song' ? 'music' : it.type === 'text' ? 'text' : it.type === 'media' ? 'image' : it.type === 'pres' ? 'presentation' : 'book')}</span><span class="t">${esc(it.title)}</span><button class="x" title="Прибрати з плану">${icon('x')}</button>`;
    li.title = 'Клік — відкрити. Перетягніть, щоб змінити порядок';
    li.onclick = guard(e => {
      if (e.target.classList.contains('x')) {
        plan.items.splice(i, 1); if (app.planPos >= plan.items.length) app.planPos = -1; save(); renderPlans();
        toast('Прибрано з плану', { action: 'Скасувати', onAction: () => { plan.items.splice(i, 0, it); save(); renderPlans(); } });
        return;
      }
      openPlanItem(i);
    });
    li.ondragstart = e => { e.dataTransfer.setData('text/x-plan', String(i)); };
    li.ondragover = e => { e.preventDefault(); li.classList.add('dragover'); };
    li.ondragleave = () => li.classList.remove('dragover');
    li.ondrop = e => {
      e.preventDefault(); e.stopPropagation(); li.classList.remove('dragover');
      const from = +e.dataTransfer.getData('text/x-plan');
      if (isNaN(from) || from === i) return;
      const [m] = plan.items.splice(from, 1);
      plan.items.splice(i, 0, m);
      if (app.planPos === from) app.planPos = i;
      save(); renderPlans();
    };
    ul.appendChild(li);
  });
  $('btnPlanPrev').disabled = !(app.planPos > 0);
  $('btnPlanNext').disabled = !(plan.items.length && app.planPos + 1 < plan.items.length);
}
export async function openPlanItem(i) {
  const plan = activePlan(); if (!plan || !plan.items[i]) return;
  const it = plan.items[i];
  if (it.type === 'song') {
    if (!app.data.songs.find(s => s.id === it.id)) { toast('Цієї пісні вже немає в бібліотеці (можливо, вона в кошику)', { err: true }); return; }
    app.planPos = i;
    await loadItem({ type: 'song', id: it.id }, { planPos: i });
  } else if (it.type === 'text') {
    app.planPos = i;
    await loadItem({ type: 'text', text: it.text }, { planPos: i });
  } else if (it.type === 'pres') {
    if (!app.data.presentations.find(p => p.id === it.id)) { toast('Цієї презентації вже немає', { err: true }); return; }
    app.planPos = i;
    await loadItem({ type: 'pres', id: it.id }, { sel: 0, planPos: i });
  } else if (it.type === 'media') {
    const idx = app.data.media.findIndex(m => m.id === it.id);
    if (idx < 0) { toast('Цього файлу вже немає в «Медіа»', { err: true }); return; }
    app.planPos = i;
    await loadItem({ type: 'media' }, { sel: idx, planPos: i });
  } else {
    app.planPos = i;
    await loadItem({ type: 'bible', bibleId: it.bibleId, book: it.book, ch: it.ch }, { sel: (it.v1 || 1) - 1, selEnd: (it.v2 || it.v1 || 1) - 1, planPos: i });
  }
  renderPlans();
}
async function newPlan() {
  const d = new Date();
  const name = await ask({ title: 'Назва плану', text: 'Наприклад: Недільне служіння', input: `Служіння ${d.toLocaleDateString('uk-UA')}` });
  if (!name) return null;
  const p = { id: uid(), name, created: Date.now(), items: [] };
  app.data.plans.unshift(p); app.data.settings.activePlan = p.id; app.planPos = -1; save(true); renderPlans();
  return p;
}
export async function addToPlan() {
  if (!app.current) return;
  let plan = activePlan();
  if (!plan) {
    plan = { id: uid(), name: `Служіння ${new Date().toLocaleDateString('uk-UA')}`, created: Date.now(), items: [] };
    app.data.plans.unshift(plan); app.data.settings.activePlan = plan.id;
  }
  let it;
  if (app.current.type === 'song') {
    const s = app.data.songs.find(x => x.id === app.current.id);
    it = { type: 'song', id: app.current.id, title: s ? s.title : 'Пісня' };
  } else if (app.current.type === 'text') {
    it = { type: 'text', text: app.current.text, title: textTitle(app.current.text) };
  } else if (app.current.type === 'pres') {
    const p = app.data.presentations.find(x => x.id === app.current.id);
    if (!p) return;
    it = { type: 'pres', id: p.id, title: p.name };
  } else if (app.current.type === 'media') {
    const i = app.sel >= 0 && !(app.selAuto && app.live.key === 'media') ? app.sel : app.live.key === 'media' ? app.live.index : -1;
    const m = app.slides[i] && app.data.media.find(x => x.id === app.slides[i].mediaId);
    if (!m) { toast('Спершу клацніть фото чи відео, яке додати в план'); return; }
    it = { type: 'media', id: m.id, title: m.name };
  } else {
    const liveHere = app.live.key === itemKey(app.current);
    let [a, z] = app.sel >= 0 && !(app.selAuto && liveHere) ? [Math.min(app.sel, app.selEnd), Math.max(app.sel, app.selEnd)] : liveHere ? [app.live.index, app.live.end] : [0, 0];
    const bible = await getBible(app.current.bibleId);
    const name = bible.books[app.current.book].name;
    const v1 = a + 1, v2 = z + 1;
    it = { type: 'bible', bibleId: app.current.bibleId, book: app.current.book, ch: app.current.ch, v1, v2, title: `${name} ${app.current.ch}:${v1}${v2 > v1 ? '-' + v2 : ''}` };
  }
  plan.items.push(it);
  save(true); renderPlans();
  toast(`Додано в план «${plan.name}» (пункт ${plan.items.length})`);
}
export function bindPlans() {
  on('btnAddPlan', 'onclick', addToPlan);
  on('planSel', 'onchange', e => { app.data.settings.activePlan = e.target.value; app.planPos = -1; save(); renderPlans(); });
  on('btnNewPlan', 'onclick', newPlan);
  on('btnRenamePlan', 'onclick', async () => { const p = activePlan(); if (!p) return; const n = await ask({ title: 'Нова назва плану', input: p.name }); if (n) { p.name = n; save(); renderPlans(); } });
  on('btnDelPlan', 'onclick', async () => {
    const p = activePlan(); if (!p || !(await confirmAsk('Видалити план?', `План «${p.name}» буде видалено. Самі пісні залишаться в бібліотеці.`, 'Видалити'))) return;
    const idx = app.data.plans.indexOf(p);
    app.data.plans = app.data.plans.filter(x => x.id !== p.id); app.data.settings.activePlan = app.data.plans[0] ? app.data.plans[0].id : null; app.planPos = -1; save(true); renderPlans();
    toast('План видалено', { action: 'Скасувати', onAction: () => { app.data.plans.splice(idx, 0, p); app.data.settings.activePlan = p.id; save(true); renderPlans(); } });
  });
  on('btnPlanNext', 'onclick', () => { const p = activePlan(); if (p && app.planPos + 1 < p.items.length) openPlanItem(app.planPos + 1); });
  on('btnPlanPrev', 'onclick', () => { const p = activePlan(); if (p && app.planPos > 0) openPlanItem(app.planPos - 1); });
}
