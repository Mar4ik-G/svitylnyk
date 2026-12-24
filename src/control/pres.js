// Презентації: імпорт (PDF → картинки) і список.
import { app } from './state.js';
import { $, esc, on, plural } from './util.js';
import { guard } from './errors.js';
import { save } from './saving.js';
import { ask, confirmAsk, toast } from './dialogs.js';
import { loadItem } from './items.js';
import { renderSlides } from './slides.js';
import { renderMonitors } from './live.js';
import { presList, presSub } from './pres-slides.js';
import { setTab } from './tabs.js';

export const presUrl = f => 'svmedia://media/' + encodeURIComponent(f);
let pdfjsLib = null;
async function loadPdfjs() {
  if (!pdfjsLib) {
    pdfjsLib = await import('../vendor/pdfjs/pdf.min.mjs');
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  }
  return pdfjsLib;
}
const canvasJpeg = (cv, q) => new Promise((res, rej) => cv.toBlob(b => b ? b.arrayBuffer().then(x => res(new Uint8Array(x)), rej) : rej(new Error('не вдалося зберегти слайд')), 'image/jpeg', q));
export let presBusy = null;   // { name, done, total }
const PRES_MAX_PAGES = 400;
export async function pdfToPresentation(name, bytes) {
  const lib = await loadPdfjs();
  const base = new URL('../vendor/pdfjs/', import.meta.url).href;
  const doc = await lib.getDocument({ data: bytes, cMapUrl: base + 'cmaps/', cMapPacked: true, standardFontDataUrl: base + 'standard_fonts/', isEvalSupported: false }).promise;
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6).replace(/[^a-z0-9]/g, '');
  const total = Math.min(doc.numPages, PRES_MAX_PAGES);
  const pages = [];
  presBusy = { name, done: 0, total }; renderPresList();
  try {
    for (let i = 1; i <= total; i++) {
      const page = await doc.getPage(i);
      const vp1 = page.getViewport({ scale: 1 });
      const scale = Math.min(2560 / vp1.width, 1440 / vp1.height);
      const vp = page.getViewport({ scale });
      const cv = document.createElement('canvas');
      cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const n3 = String(i).padStart(3, '0');
      const f = `pr-${id}-${n3}.jpg`, t = `pr-${id}-${n3}-t.jpg`;
      await api.presSavePage(f, await canvasJpeg(cv, 0.9));
      const tc = document.createElement('canvas');
      tc.width = 400; tc.height = Math.max(1, Math.round(400 * cv.height / cv.width));
      tc.getContext('2d').drawImage(cv, 0, 0, tc.width, tc.height);
      await api.presSavePage(t, await canvasJpeg(tc, 0.82));
      pages.push({ f, t, w: cv.width, h: cv.height });
      cv.width = cv.height = 0; page.cleanup();
      presBusy.done = i; renderPresList();
    }
  } catch (e) {
    for (const pg of pages) { api.deleteMedia(pg.f).catch(() => {}); api.deleteMedia(pg.t).catch(() => {}); }
    throw e;
  } finally { presBusy = null; try { doc.destroy(); } catch {} }
  if (!pages.length) throw new Error('у файлі немає сторінок');
  return { id, name, pages, added: Date.now(), cut: doc.numPages > total ? doc.numPages : 0 };
}
const NEED_PDF_TEXT = () => (navigator.platform.startsWith('Mac')
  ? 'Щоб відкрити цей файл, потрібен Keynote, PowerPoint або безкоштовний LibreOffice.'
  : 'Щоб відкрити PowerPoint-файл, на комп’ютері потрібен PowerPoint або безкоштовний LibreOffice.')
  + '\n\nНайпростіше — збережіть презентацію як PDF (Файл → Зберегти як → PDF або «Експорт → PDF») і перетягніть PDF сюди. Так слайди виглядатимуть точно як в оригіналі.';
export let presImporting = false;
export function setPresImporting(on) { presImporting = on; if (!on) { presBusy = null; renderPresList(); } }
export async function importPresentations(paths) {
  if (presImporting) { toast('Зачекайте, попередня презентація ще готується'); return; }
  setPresImporting(true);
  setTab('pres');
  const bad = []; let last = null;
  try {
    for (const src of paths) {
      const nm = String(src).split(/[\\/]/).pop();
      presBusy = { name: nm.replace(/\.[^.]+$/, ''), done: 0, total: 0, converting: !/\.pdf$/i.test(nm) }; renderPresList();
      const r = await api.presToPdf(src);
      if (!r.ok) { bad.push(r.error === 'NEED_PDF' ? `${nm}: не вдалося відкрити.\n${NEED_PDF_TEXT()}` : `${nm}: ${r.error}`); continue; }
      try {
        const p = await pdfToPresentation(r.name, r.data);
        app.data.presentations.unshift(p); save(true); last = p;
        if (p.cut) bad.push(`${nm}: показано перші ${PRES_MAX_PAGES} з ${p.cut} сторінок`);
      } catch (e) { console.warn(e); bad.push(`${nm}: не вдалося прочитати (${e.message || e})`); }
    }
  } finally { setPresImporting(false); }
  if (last) { await loadItem({ type: 'pres', id: last.id }, { sel: 0 }); toast(`Презентацію додано: ${last.pages.length} ${plural(last.pages.length, 'слайд', 'слайди', 'слайдів')}`); }
  if (bad.length) await ask({ title: bad.length === paths.length ? 'Презентацію не додано' : 'Не все вдалося', text: bad.join('\n\n') });
}
export function renderPresList() {
  const ul = $('presList'); if (!ul) return;
  ul.innerHTML = '';
  if (presBusy) {
    const li = document.createElement('li'); li.className = 'busy';
    const pct = presBusy.total ? Math.round(presBusy.done / presBusy.total * 100) : 4;
    li.innerHTML = `<span class="t">${presBusy.total ? `Готую «${esc(presBusy.name)}»: слайд ${presBusy.done} з ${presBusy.total}` : presBusy.converting ? `Відкриваю «${esc(presBusy.name)}» через PowerPoint / Keynote… (може зайняти до хвилини)` : `Відкриваю «${esc(presBusy.name)}»…`}</span><span class="bar"><i style="width:${pct}%"></i></span>`;
    ul.appendChild(li);
  }
  if (!app.data.presentations.length && !presBusy) {
    ul.innerHTML = `<li class="empty-li">Перетягніть сюди PDF або PowerPoint (.pptx).<br><br>Презентацію, зроблену в Claude, завантажте як PDF чи PowerPoint і теж просто перетягніть у вікно.</li>`;
    return;
  }
  app.data.presentations.forEach((p, i) => {
    const li = document.createElement('li'); li.draggable = true;
    if (app.current && app.current.type === 'pres' && app.current.id === p.id) li.classList.add('active');
    const isLive = app.live.key === 'pres:' + p.id;
    if (isLive) li.classList.add('live-now');
    const L = presList(p), ls = isLive ? L[app.live.index] : null;
    const where = ls ? (ls.insId ? ls.label : `слайд ${ls.num || ls.page + 1} з ${p.pages.length}`) : '';
    li.innerHTML = `<span class="th"><img loading="lazy" src="${presUrl(p.pages[0].t || p.pages[0].f)}" alt=""></span><span class="info"><span class="t">${esc(p.name)}</span><span class="m">${isLive ? `на екрані · ${esc(where)}` : esc(presSub(p))}</span></span><button class="x" title="Видалити">${icon('x')}</button>`;
    li.title = 'Клік — відкрити. Подвійний клік — перейменувати. Перетягніть, щоб змінити порядок';
    li.onclick = guard(e => { if (e.target.closest('.x')) return deletePresentation(p); return loadItem({ type: 'pres', id: p.id }, { sel: isLive ? undefined : 0 }); });
    li.ondblclick = guard(async e => {
      if (e.target.closest('button')) return;
      const nm = await ask({ title: 'Назва презентації', input: p.name });
      if (nm) { p.name = nm; save(); renderPresList(); if (app.current && app.current.type === 'pres' && app.current.id === p.id) loadItem(app.current, { sel: app.sel, selEnd: app.selEnd }); }
    });
    li.ondragstart = e => e.dataTransfer.setData('text/x-pres', String(i));
    li.ondragover = e => { if ([...e.dataTransfer.types].includes('text/x-pres')) { e.preventDefault(); li.classList.add('dragover'); } };
    li.ondragleave = () => li.classList.remove('dragover');
    li.ondrop = e => {
      const from = +e.dataTransfer.getData('text/x-pres'); li.classList.remove('dragover');
      if (isNaN(from) || from === i) return;
      e.preventDefault(); e.stopPropagation();
      const [x] = app.data.presentations.splice(from, 1); app.data.presentations.splice(i, 0, x);
      save(); renderPresList();
    };
    ul.appendChild(li);
  });
}
export async function deletePresentation(p) {
  if (app.live.key === 'pres:' + p.id && !app.hidden && !app.black) { toast('Ця презентація зараз на екрані. Спершу сховайте її або покажіть інше.', { err: true }); return; }
  if (!await confirmAsk('Видалити презентацію?', `«${p.name}» буде видалено з програми. Ваш оригінальний файл на комп’ютері залишиться.`, 'Видалити')) return;
  app.data.presentations = app.data.presentations.filter(x => x.id !== p.id);
  save(true);
  for (const pg of p.pages) { api.deleteMedia(pg.f).catch(() => {}); if (pg.t) api.deleteMedia(pg.t).catch(() => {}); }
  if (app.current && app.current.type === 'pres' && app.current.id === p.id) { app.current = null; app.slides = []; app.sel = app.selEnd = -1; $('itemTitle').textContent = ''; renderSlides(); renderMonitors(); }
  renderPresList();
}
export function bindPres() {
  on('btnAddPres', 'onclick', async () => { const paths = await api.pickPresentations(); if (paths.length) await importPresentations(paths); });
}
