import { app } from './state.js';
import { $, esc } from './util.js';
import { guard } from './errors.js';
import { save } from './saving.js';
import { ask, confirmAsk, toast } from './dialogs.js';
import { getBible } from './bible.js';
import { loadItem } from './items.js';
import { pdfToPresentation, presImporting, setPresImporting } from './pres.js';
import { canonFor, chFor, setPresNote } from './pres-slides.js';
import { setTab } from './tabs.js';

// Запрошення проповідників: створити посилання, побачити, що презентацію надіслано, прийняти її в бібліотеку.
// data.invites: [{ id, link, url, speaker, title, exp, rev, gotRev, presId, added }]; rev — що є на сайті, gotRev — що вже прийнято.
// added — посилання створили на іншому комп'ютері, а тут лише вставили: ключ не потрібен, і скасувати його звідси не можна.
const cloudCfg = () => app.data.settings.cloud || {};
const cfgOf = inv => inv.added ? { url: inv.url } : { url: inv.url, key: cloudCfg().key };
export let invBusy = null, invPolling = false;

export function normalizeInvites(d) {
  const now = Date.now() / 1000;
  d.invites = Array.isArray(d.invites) ? d.invites.filter(x => x && /^[a-f0-9]{32}$/.test(x.id) && typeof x.link === 'string' && typeof x.url === 'string' && x.exp > now) : [];
}
const invName = v => v.speaker || v.title || 'Проповідник';

function renderInvites() {
  const box = $('inviteBox'); if (!box) return;
  box.innerHTML = app.data.invites.map(v => {
    const fresh = v.rev > (v.gotRev || 0), busy = invBusy === v.id;
    const sub = busy ? 'Завантажую…' : fresh ? (v.gotRev ? 'Проповідник надіслав зміни' : 'Презентація готова') : v.gotRev ? 'Прийнято' : 'Чекаємо на презентацію';
    return `<div class="inv${fresh ? ' fresh' : ''}" data-id="${v.id}"><span class="info"><span class="t">${esc(invName(v))}${v.speaker && v.title ? ` · ${esc(v.title)}` : ''}</span><span class="m">${sub}</span></span>
      ${fresh ? `<button class="primary" data-a="take" ${invBusy ? 'disabled' : ''}>Прийняти</button>` : '<button data-a="copy" title="Скопіювати посилання для проповідника">Посилання</button>'}
      <button class="icon-btn" data-a="del" title="${v.added ? 'Прибрати зі списку' : 'Скасувати посилання'}">${icon('x')}</button></div>`;
  }).join('');
}

export async function pollInvites() {
  if (invPolling || !app.data.invites.length) return;
  invPolling = true;
  let news = null, dirty = false;
  try {
    for (const v of [...app.data.invites]) {
      const r = await api.cloud('status', cfgOf(v), v.id);
      if (!r.ok) continue;                                   // немає інтернету: спробуємо наступного разу
      if (!r.value) { if (v.exp <= Date.now() / 1000) { app.data.invites = app.data.invites.filter(x => x !== v); dirty = true; } continue; }
      const rev = r.value.sub ? r.value.sub.rev : 0;
      if (rev > (v.rev || 0)) { v.rev = rev; news = v; dirty = true; }
    }
  } finally { invPolling = false; }
  if (dirty) { save(); renderInvites(); }
  if (news) toast(`${invName(news)}: ${news.gotRev ? 'надіслано зміни до презентації' : 'презентація готова'}`, { action: 'Відкрити', onAction: () => setTab('pres') });
}

// дані з сайту — чужі: беремо лише те, що має правильну форму
async function submissionToPres(p, sub) {
  const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
  p.inserts = [];
  for (const x of (Array.isArray(sub.inserts) ? sub.inserts : []).slice(0, 200)) {
    if (!x || !/^b[a-z0-9]{1,30}$/.test(x.id) || p.inserts.some(i => i.id === x.id) || !int(x.book, 0, 65) || !int(x.ch, 1, 151) || !int(x.v1, 1, 180) || !int(x.v2, x.v1, 180)) continue;
    let bibleId = app.bibleList.some(b => b.id === x.bibleId) ? x.bibleId : app.data.settings.bibleId, ch = x.ch;
    if (x.church && app.data.settings.bibleId && bibleId !== app.data.settings.bibleId) {
      // «Як у церкві»: той самий вірш, але в перекладі, вибраному в програмі (псалми можуть мати іншу нумерацію)
      const target = app.data.settings.bibleId;
      const from = await getBible(bibleId), to = await getBible(target), c = chFor(target, x.book, canonFor(bibleId, x.book, ch));
      const bk = from && to && to.books[x.book];
      if (bk && bk.chapters && bk.chapters[c - 1] && bk.chapters[c - 1].length >= x.v2) { bibleId = target; ch = c; }
    }
    p.inserts.push({ id: x.id, bibleId, book: x.book, ch, v1: x.v1, v2: x.v2, joined: !!x.joined, after: 0 });
  }
  p.order = Array.isArray(sub.order) ? sub.order.filter(t => typeof t === 'string') : [];
  PresOrder.syncAfter(p);
  p.skip = []; p.notes = {};
  const src = sub.notes && typeof sub.notes === 'object' ? sub.notes : {};
  for (const t of p.order) if (typeof src[t] === 'string') setPresNote(p, t, src[t]);
}

async function acceptInvite(v) {
  if (presImporting || invBusy) { toast('Зачекайте, попередня презентація ще готується'); return; }
  invBusy = v.id; setPresImporting(true); renderInvites();
  try {
    const s = await api.cloud('status', cfgOf(v), v.id);
    if (!s.ok) throw new Error(s.error);
    if (!s.value || !s.value.sub) throw new Error('Посилання вже не діє або презентацію ще не надіслано');
    const sub = s.value.sub;
    const f = await api.cloud('pdf', cfgOf(v), v.id, sub.pdf);
    if (!f.ok) throw new Error(f.error);
    const nm = String(sub.name || v.title || 'Презентація').slice(0, 120);
    const p = await pdfToPresentation(v.speaker ? `${v.speaker}: ${nm}` : nm, f.value);
    await submissionToPres(p, sub);
    // попередню версію не видаляємо: оператор міг щось у ній змінити
    const old = app.data.presentations.find(x => x.id === v.presId);
    if (old) old.name = old.name.replace(/ \(попередня версія\)$/, '') + ' (попередня версія)';
    app.data.presentations.unshift(p);
    v.rev = v.gotRev = sub.rev; v.presId = p.id;
    save(true);
    await loadItem({ type: 'pres', id: p.id }, { sel: 0 });
    toast(old ? 'Нову версію додано. Попередня лишилась у списку.' : 'Презентацію прийнято. Для показу інтернет уже не потрібен.', { ms: 5000 });
  } catch (e) {
    api.log('invite: ' + (e && e.message));
    await ask({ title: 'Презентацію не прийнято', text: (e && e.message) || String(e) });
  } finally { invBusy = null; setPresImporting(false); renderInvites(); }
}

async function copyInvite(v) { await api.writeClipboard(v.link); toast('Посилання скопійовано. Надішліть його проповіднику.'); }

// Проповідь готували за посиланням з іншого комп'ютера: те саме посилання дає ті самі слайди, місця й нотатки.
const LINK = /https?:\/\/[^\s#]+#([a-f0-9]{32})(?![a-f0-9])/i;
async function addByLink() {
  const clip = LINK.exec(await api.readClipboard().catch(() => '') || '');
  const raw = await ask({ title: 'Додати за посиланням', text: 'Вставте посилання, за яким готували презентацію. Прийдуть ті самі слайди, місця з Біблії й нотатки.', input: clip ? clip[0] : '' });
  if (!raw) return;
  const m = LINK.exec(raw);
  if (!m) { toast('Це не посилання на презентацію. Скопіюйте його повністю, разом із частиною після #', { err: true }); return; }
  const id = m[1].toLowerCase();
  let v = app.data.invites.find(x => x.id === id);
  if (v && v.gotRev && v.gotRev >= (v.rev || 0) && app.data.presentations.some(p => p.id === v.presId)) {
    await pollInvites();
    if (v.gotRev >= v.rev) { await loadItem({ type: 'pres', id: v.presId }, { sel: 0 }); toast('Ця презентація вже є, відкриваю її'); return; }
  }
  if (!v) {
    const url = new URL(m[0]).origin, r = await api.cloud('status', { url }, id);
    if (!r.ok) { toast(r.error, { err: true }); return; }
    if (!r.value || !Number.isFinite(r.value.exp)) { toast('Це посилання вже не діє', { err: true }); return; }
    const s = r.value, txt = (t, n) => typeof t === 'string' ? t.slice(0, n) : '';
    v = { id, link: `${url}/#${id}`, url, speaker: txt(s.speaker, 80), title: txt(s.title, 120), exp: s.exp, rev: s.sub ? s.sub.rev : 0, gotRev: 0, added: true };
    app.data.invites.unshift(v); save(true); renderInvites();
    if (!s.sub) { toast('Презентацію ще не надіслано. Щойно її надішлють, тут з’явиться «Прийняти».', { ms: 6000 }); return; }
  }
  await acceptInvite(v);
}

async function removeInvite(v) {
  if (v.added) {
    if (!await confirmAsk('Прибрати зі списку?', `Саме посилання діятиме далі.${v.gotRev ? ' Прийнята презентація лишиться у програмі.' : ''}`, 'Прибрати')) return;
    app.data.invites = app.data.invites.filter(x => x !== v); save(); renderInvites(); return;
  }
  if (!await confirmAsk('Скасувати посилання?', `${invName(v)} більше не зможе відкрити сторінку, а надіслане буде видалено із сайту.${v.gotRev ? ' Прийнята презентація лишиться у програмі.' : ''}`, 'Скасувати посилання')) return;
  const r = await api.cloud('remove', cfgOf(v), v.id);
  if (!r.ok && !/не діє/.test(r.error)) { toast(r.error, { err: true }); return; }
  app.data.invites = app.data.invites.filter(x => x !== v); save(); renderInvites();
}

function openInvite() {
  if (!cloudCfg().url || !cloudCfg().key) {
    $('styleDrawer').classList.remove('hidden'); $('cloudUrl').scrollIntoView({ block: 'center' }); $('cloudUrl').focus();
    toast('Спершу один раз підключіть сайт: вкажіть адресу й ключ', { ms: 5000 }); return;
  }
  $('invSpeaker').value = $('invTitle').value = ''; $('invErr').textContent = '';
  $('inviteModal').classList.remove('hidden'); setTimeout(() => $('invSpeaker').focus(), 30);
}

async function createInvite() {
  const b = $('invCreate'); if (b.disabled) return;
  b.disabled = true; $('invErr').textContent = '';
  try {
    const cfg = { url: cloudCfg().url, key: cloudCfg().key };
    const r = await api.cloud('create', cfg, { speaker: $('invSpeaker').value.trim(), title: $('invTitle').value.trim(), days: +$('invDays').value });
    if (!r.ok) { $('invErr').textContent = r.error; return; }
    const v = { id: r.value.id, link: r.value.link, url: cfg.url, speaker: r.value.speaker, title: r.value.title, exp: r.value.exp, rev: 0, gotRev: 0 };
    app.data.invites.unshift(v); save(true); renderInvites();
    $('inviteModal').classList.add('hidden');
    await copyInvite(v);
  } finally { b.disabled = false; }
}

export function bindInvites() {
  $('btnInvite').onclick = guard(openInvite);
  $('btnInviteAdd').onclick = guard(addByLink);
  $('invClose').onclick = $('invCancel').onclick = () => $('inviteModal').classList.add('hidden');
  $('invCreate').onclick = guard(createInvite);
  $('inviteModal').addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); $('inviteModal').classList.add('hidden'); }
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); guard(createInvite)(); }
  });
  $('inviteBox').onclick = guard(e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const v = app.data.invites.find(x => x.id === b.closest('.inv').dataset.id); if (!v) return;
    return b.dataset.a === 'take' ? acceptInvite(v) : b.dataset.a === 'copy' ? copyInvite(v) : removeInvite(v);
  });
  $('cloudUrl').value = cloudCfg().url || ''; $('cloudKey').value = cloudCfg().key || '';
  $('cloudSave').onclick = guard(async () => {
    const cfg = { url: $('cloudUrl').value.trim(), key: $('cloudKey').value.trim() };
    $('cloudState').textContent = 'Перевіряю…';
    const r = await api.cloud('ping', cfg);
    $('cloudState').textContent = r.ok ? 'Підключено. Запрошуйте проповідників у вкладці «Презентації».' : r.error;
    if (r.ok) { app.data.settings.cloud = cfg; save(true); }
  });
  renderInvites();
  setTimeout(guard(pollInvites), 4000);
  setInterval(guard(pollInvites), 120000);
}
