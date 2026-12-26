// Світильник — міні-пульт для телефону.
// Лише надсилає команди пульту на комп'ютері; усе, що на екрані, приходить звідти ж.
'use strict';
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n, cls) => window.icon(n, cls);
  let S = null, style = {}, tab = 'now';
  const stack = { now: [], songs: [], bible: [], media: [], more: [], preach: [] };   // відкриті екрани в кожній вкладці
  // Режим пульта на цьому пристрої (запам'ятовується): 'bible' — лише Біблія для проповідника (планшет на кафедрі),
  // 'full' — повний пульт (пісні, Біблія, презентації з нотатками, медіа). Поки не вибрано — показуємо вибір.
  const store = { get: k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  let uiMode = ['bible', 'full'].includes(store.get('svMode')) ? store.get('svMode') : '';
  let choosing = !uiMode;
  const itemKey = it => !it ? '' : it.type === 'song' || it.type === 'pres' ? it.type + ':' + it.id : it.type === 'bible' ? `bible:${it.bibleId}:${it.book}:${it.ch}` : it.type === 'text' ? 'text:' + (it.text || '').length + ':' + (it.text || '').slice(0, 40) : it.type;

  // ---------- зв'язок ----------
  async function api(cmd, quiet) {
    try {
      const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cmd), credentials: 'same-origin' });
      if (r.status === 401) { location.reload(); return null; }
      const j = await r.json();
      if (j && j.error) { if (!quiet) toast(j.error, true); return null; }
      return j;
    } catch (e) { if (!quiet) toast('Немає зв’язку з комп’ютером', true); return null; }
  }
  function connect() {
    const es = new EventSource('/events');
    es.addEventListener('state', e => { S = JSON.parse(e.data); $('offline').classList.add('hidden'); onState(); });
    es.addEventListener('style', e => { style = JSON.parse(e.data); drawScreen(); });
    es.addEventListener('logout', () => { es.close(); location.reload(); });
    es.onerror = () => {
      $('offline').classList.remove('hidden');
      if (es.readyState === 2) setTimeout(async () => { const r = await fetch('/api', { method: 'POST', body: '{"cmd":"state"}', headers: { 'Content-Type': 'application/json' } }).catch(() => null); if (r && r.status === 401) location.reload(); else connect(); }, 2000);
    };
  }
  let toastT = null;
  function toast(t, err) {
    const el = $('toast'); el.textContent = t; el.className = 'toast' + (err ? ' err' : '');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.add('hidden'), err ? 3500 : 1800);
  }
  const buzz = () => { try { navigator.vibrate && navigator.vibrate(12); } catch {} };

  // ---------- що на екрані ----------
  function drawScreen() {
    if (!S) return;
    const el = $('screenIn');
    try { SV.render(el, { mode: S.screen.mode, slide: S.screen.slide, style }, { width: 1920, height: 1080, scaleTo: el }); } catch (e) { console.warn(e); }
  }
  setInterval(() => { if (S && S.screen && S.screen.slide && (S.screen.slide.countdown || S.screen.slide.loop)) drawScreen(); }, 500);
  function drawTop() {
    const L = S.live, has = !!S.screen.slide;
    $('screen').classList.toggle('live', has && !S.hidden && !S.black);
    const b = $('stateBadge');
    b.textContent = S.black ? 'ЕКРАН ВИМКНЕНО' : S.hidden && has ? 'СХОВАНО' : has ? 'НА ЕКРАНІ' : '';
    b.className = 'state' + (S.black || S.hidden ? ' grey' : '');
    $('nowTitle').textContent = has ? (L.label || 'На екрані') : 'Нічого не показано';
    $('nowSub').textContent = has ? (L.ref || '') : 'Оберіть пісню, вірш чи фото внизу';
    $('bHide').classList.toggle('on', S.hidden);
    $('bHide').innerHTML = S.hidden ? ic('eye') + '<span>Показати</span>' : ic('eye-off') + '<span>Сховати</span>';
    $('bBlack').classList.toggle('on', S.black);
    $('bBlack').innerHTML = S.black ? ic('sun') + '<span>Увімкнути</span>' : ic('power') + '<span>Вимкнути</span>';
  }

  // ---------- навігація ----------
  function setTab(t) {
    if (tab === t && stack[t].length) stack[t] = [];     // повторне натискання — на початок вкладки
    tab = t; store.set('svTab', t);
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    render(true);
  }
  function push(view) { stack[tab].push(view); render(true); }
  function pop() { stack[tab].pop(); render(true); }
  function render(scrollTop) {
    if (choosing) { document.body.classList.remove('pres'); renderChooser(); return; }
    if (!S) { $('view').innerHTML = '<div class="hint">З’єднуюсь із Світильником…</div>'; return; }
    const top = stack[tab][stack[tab].length - 1];
    const v = $('view'), keep = v.scrollTop;
    if (top && top.search) renderResults(top);
    else if (top && top.chapters) renderChapters(top);
    else if (top) renderItem(top);
    else ({ now: renderNow, songs: renderSongs, bible: renderBible, media: renderMedia, more: renderMore, preach: renderPreach })[tab]();
    // поки на екрані презентація з нотатками, екран угорі менший, а нотатки займають решту
    const pres = !!$('presenter') || (tab === 'now' && !stack.now.length && !!S.presenter);
    if (document.body.classList.contains('pres') !== pres) { document.body.classList.toggle('pres', pres); setTimeout(drawScreen, 220); }
    v.scrollTop = scrollTop ? 0 : keep;
    const note = $('pBody'), sel = top && top.read && scrollTop && v.querySelector('.sel');
    if (note && note.dataset.k === noteAt.k) note.scrollTop = noteAt.top;
    if (sel) sel.scrollIntoView({ block: 'center' });
  }
  // довгу нотатку гортають — після оновлення з комп'ютера лишаємось на тому ж рядку
  let noteAt = { k: '', top: 0 };
  $('view').addEventListener('scroll', e => { if (e.target.id === 'pBody') noteAt = { k: e.target.dataset.k, top: e.target.scrollTop }; }, true);
  // розмір тексту нотаток і віршів, свій на кожному пристрої
  const SIZES = [0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2];
  let size = SIZES.includes(+store.get('svRead')) ? +store.get('svRead') : 1;
  const applySize = () => document.body.style.setProperty('--rs', size);
  const sizeBtns = () => `<button class="rbtn" data-size="-1" aria-label="Менший текст">A−</button><button class="rbtn" data-size="1" aria-label="Більший текст">A+</button>`;
  $('view').addEventListener('click', e => {
    const b = e.target.closest('[data-size]'); if (!b) return;
    size = SIZES[Math.max(0, Math.min(SIZES.length - 1, SIZES.indexOf(size) + +b.dataset.size))]; store.set('svRead', size); applySize();
  });
  applySize();
  let lastLiveKey = null, lastLiveRev = null, lastSig = '';
  function onState() {
    drawTop(); drawScreen();
    if (S.live.key !== lastLiveKey || S.live.rev !== lastLiveRev) { nowCache = null; lastLiveKey = S.live.key; lastLiveRev = S.live.rev; }
    // відкритий на телефоні список того самого пункту застарів (на комп'ютері переставили/сховали/додали) — оновити
    for (const t of Object.keys(stack)) {
      const top = stack[t][stack[t].length - 1];
      if (top && top.item && top.rev != null && S.live.item && itemKey(top.item) === itemKey(S.live.item) && top.rev !== S.live.rev && !top.refreshing) {
        top.refreshing = true;
        api({ cmd: 'open', item: top.item }, true).then(r => { const i = stack[t].indexOf(top); if (r && i >= 0) { stack[t][i] = { ...top, ...r, refreshing: false }; if (t === tab) render(false); } else top.refreshing = false; });
      }
    }
    // перемальовуємо список лише коли змінилось щось помітне (не час відео)
    const v = S.video ? { ...S.video, t: 0 } : null;
    const sig = JSON.stringify([S.live.key, S.live.rev, S.mediaRev, S.live.index, S.live.end, S.live.special, S.hidden, S.black, v, S.pins, S.plan, S.pres, S.mediaCount, S.loop, S.songsTotal, S.music, S.presenter, S.bible]);
    if (sig !== lastSig) {
      lastSig = sig;
      const typing = document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName);
      if (choosing) {}
      else if (stack[tab].length || ['now', 'songs', 'media'].includes(tab) || !typing) render(false);
    }
    else if (S.video) { const t = $('view').querySelector('.vbar .time'); if (t) t.textContent = fmt(S.video.t) + ' / ' + fmt(S.video.d); }
  }

  // ---------- відкритий елемент (пісня, розділ Біблії, презентація…) ----------
  async function openItem(item, extra = {}) {
    const r = await api({ cmd: 'open', item });
    if (r) push({ ...r, ...extra });
  }
  function liveRange(item) { return S.live.key && itemKey(S.live.item) === itemKey(item) && S.live.item ? [S.live.index, S.live.end] : null; }
  function slidesHtml(o, grid) {
    const lr = liveRange(o.item), sel = o.sel;
    if (grid) return `<div class="grid">${o.slides.map((s, i) => {
      const on = lr && i >= lr[0] && i <= lr[1];
      const inner = s.th ? `<img loading="lazy" src="${esc(s.th)}" alt="">` : `<div class="txt">${esc(s.t || s.l)}</div>`;
      return `<button class="tile${on ? ' live' : ''}${s.skip ? ' skip' : ''}" data-i="${i}">${inner}<span class="num">${s.no === 0 ? ic('book') : s.no != null ? s.no : i + 1}</span>${s.k === 'video' ? `<span class="kind">${ic('video')}</span>` : ''}${s.n ? `<span class="kind note" title="${esc(s.n)}">${ic('message')}</span>` : ''}</button>`;
    }).join('')}</div>`;
    return `<div class="slides${o.item.type === 'bible' ? ' bible' : ''}${o.read ? ' read' : ''}">${o.slides.map((s, i) => {
      const on = lr && i >= lr[0] && i <= lr[1];
      const isSel = !on && sel && i >= sel[0] && i <= sel[1];
      return `<button class="sl${on ? ' live' : ''}${isSel ? ' sel' : ''}${s.miss ? ' miss' : ''}" data-i="${i}"><span class="n">${o.item.type === 'bible' ? esc(s.l) : i + 1}</span><span class="b">${s.l && o.item.type !== 'bible' ? `<div class="l">${esc(s.l)}</div>` : ''}<div class="t">${esc(s.t)}</div></span></button>`;
    }).join('')}</div>`;
  }
  function renderItem(o) {
    const grid = o.item.type === 'pres' || o.item.type === 'media';
    let h = `<div class="bar${o.read ? ' stick' : ''}"><button class="back" id="bBack">${ic('chev-left')}Назад</button><div class="bt"><b>${esc(o.title)}</b>${o.sub ? `<span>${esc(o.sub)}</span>` : ''}</div></div>`;
    if (o.item.type === 'bible') {
      h += `<div class="btns" style="margin-bottom:10px">`;
      if (o.sel && !o.read) h += `<button class="btn primary grow" id="bShowSel">${ic('play')}Показати ${o.sel[0] === o.sel[1] ? 'вірш ' + (o.sel[0] + 1) : 'вірші ' + (o.sel[0] + 1) + '–' + (o.sel[1] + 1)}</button>`;
      h += `<button class="btn" id="bChPrev" aria-label="Попередній розділ">${ic('chev-left')}</button><button class="btn" id="bChNext" aria-label="Наступний розділ">${ic('chev-right')}</button>${sizeBtns()}</div>`;
    }
    if (o.item.type === 'pres') h += presenterHtml(o.item);
    if (!o.slides.length) h += '<div class="hint">Тут порожньо</div>';
    else h += slidesHtml(o, grid);
    if (o.item.type === 'bible' && o.slides.length) h += `<div class="hint" style="padding:14px">${o.read ? 'Це видно лише вам. На екрані нічого не змінюється.' : 'Натисніть на вірш — і він одразу з’явиться на екрані'}</div>`;
    $('view').innerHTML = h;
    $('bBack').onclick = pop;
    bindPresenter();
    if (!o.read) $('view').querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const i = +b.dataset.i; show(o.item, i, i, (o.slides[i] || {}).u); });
    if ($('bShowSel')) $('bShowSel').onclick = () => show(o.item, o.sel[0], o.sel[1]);
    if ($('bChPrev')) {
      const go = async d => { const it = { ...o.item, ch: o.item.ch + d }; if (it.ch < 1) return; const r = await api({ cmd: 'open', item: it }); if (r && r.slides.length) { stack[tab][stack[tab].length - 1] = { ...r, read: o.read }; render(true); } };
      $('bChPrev').onclick = () => go(-1); $('bChNext').onclick = () => go(1);
    }
    scrollToLive();
  }
  let scrolledFor = '';
  function scrollToLive() {
    const el = $('view').querySelector('.live, .sel');
    const k = (S.live.key || '') + ':' + S.live.index + ':' + tab + stack[tab].length;
    if (el && scrolledFor !== k) { scrolledFor = k; el.scrollIntoView({ block: 'center' }); }
  }
  async function show(item, a, z, u) {
    buzz();
    const r = await api({ cmd: 'show', item, a, z: z == null ? a : z, ...(u ? { u } : {}) });
    if (r) toast('На екрані');
  }

  // ---------- вкладка «Зараз» ----------
  let nowCache = null, nowLoading = false;
  async function renderNow() {
    const L = S.live;
    let h = '';
    if (S.video) {
      h += `<div class="card"><div class="ct">${ic('video')} Відео на екрані</div><div class="vbar"><button class="btn ${S.video.playing ? '' : 'primary'}" id="vPlay">${ic(S.video.playing ? 'pause' : 'play')}${S.video.playing ? 'Пауза' : 'Пуск'}</button><button class="btn" id="vRestart">${ic('reset')}</button><button class="btn" id="vMute">${ic(S.video.muted ? 'mute' : 'volume')}</button><span class="time">${fmt(S.video.t)} / ${fmt(S.video.d)}</span></div></div>`;
    }
    if (L.special) {
      h += `<div class="card"><div class="ct">${L.special === 'countdown' ? 'Іде зворотний відлік' : 'Іде слайд-шоу по колу'}</div><button class="btn live" id="bStop">${ic('square')}Зупинити</button></div>`;
    }
    if (!L.item) {
      if (!L.special) h += `<div class="hint">${ic('monitor')}Зараз нічого не показано.<br>Оберіть пісню, вірш, фото чи презентацію у вкладках унизу.</div>`;
      $('view').innerHTML = h; bindNow(); return;
    }
    if (!nowCache || itemKey(nowCache.item) !== itemKey(L.item)) {
      $('view').innerHTML = h + '<div class="hint">Завантажую…</div>'; bindNow();
      if (nowLoading) return;
      nowLoading = true;
      const r = await api({ cmd: 'open', item: L.item }, true);
      nowLoading = false;
      nowCache = r;
      if (tab === 'now' && !stack.now.length) render(false);
      return;
    }
    const o = nowCache, grid = o.item.type === 'pres' || o.item.type === 'media';
    h += (o.item.type === 'pres' ? presenterHtml(o.item) : '') + `<h2>${esc(o.title)}<span class="sp"></span></h2>` + slidesHtml(o, grid);
    $('view').innerHTML = h; bindNow();
    $('view').querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const i = +b.dataset.i; show(o.item, i, i, (o.slides[i] || {}).u); });
    scrollToLive();
  }
  function bindNow() {
    if ($('vPlay')) $('vPlay').onclick = () => api({ cmd: 'video', action: 'toggle' });
    if ($('vRestart')) $('vRestart').onclick = () => api({ cmd: 'video', action: 'restart' });
    if ($('vMute')) $('vMute').onclick = () => api({ cmd: 'video', action: 'mute' });
    if ($('bStop')) $('bStop').onclick = () => api({ cmd: 'stop' });
    bindPresenter();
  }
  const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  // ---------- режим доповідача: нотатка до слайда й що далі (як у Google Slides) ----------
  function presenterHtml(item) {
    const P = S.presenter;
    if (!P || S.live.key !== 'pres:' + item.id) return '';
    const nx = P.next, pl = P.place, full = store.get('svNotes') === '1';
    const note = P.note ? `<div class="pnote">${esc(P.note)}</div>` : pl ? '' : `<div class="pnote empty">До цього слайда нотатки немає. Додати її можна на комп’ютері: кнопка з хмаринкою на слайді.</div>`;
    const place = pl ? `<div class="pplace"><b>${esc(pl.ref)}</b><div class="pverse">${esc(pl.text)}</div><button class="btn" id="bRead">${ic('book')}Читати весь розділ</button></div>` : '';
    const next = nx ? `<div class="pnext">${nx.th ? `<div class="pth"><img src="${esc(nx.th)}" alt=""></div>` : `<div class="pth txt">${ic('book')}</div>`}<div class="pnt"><div class="pl">Далі</div><b>${esc(nx.l)}</b>${nx.n || nx.t ? `<span>${esc((nx.n || nx.t).split('\n')[0])}</span>` : ''}</div></div>`
      : `<div class="pnext"><div class="pnt"><div class="pl">Далі</div><b>Це останній слайд</b></div></div>`;
    return `<div class="presenter" id="presenter"><div class="pmain"><div class="phead"><div class="pl">${pl ? (P.note ? 'Нотатка й місце' : 'Місце') : 'Нотатка · ' + esc(P.label)}${P.total ? ` · ${P.pos}/${P.total}` : ''}</div>${sizeBtns()}<button class="rbtn${full ? ' on' : ''}" id="bNotes" aria-label="${full ? 'Повернути слайди' : 'Нотатки на весь екран'}">${ic(full ? 'x' : 'maximize')}</button></div>
      <div class="pbody" id="pBody" data-k="${esc(S.live.key + ':' + S.live.index)}">${note}${place}</div></div>${next}</div>`;
  }
  function bindPresenter() {
    if ($('bNotes')) $('bNotes').onclick = () => { buzz(); store.set('svNotes', store.get('svNotes') === '1' ? '' : '1'); applyNotes(); render(true); };
    if ($('bRead')) $('bRead').onclick = async () => {
      const pl = S.presenter && S.presenter.place; if (!pl) return;
      const r = await api({ cmd: 'open', item: pl.item, sel: pl.sel });
      if (r) push({ ...r, read: true });      // лише читати: дотик до вірша нічого не змінює на екрані
    };
  }
  const applyNotes = () => document.body.classList.toggle('notes-full', store.get('svNotes') === '1');

  // ---------- вибір режиму ----------
  function setMode(m) {
    uiMode = m; choosing = false; store.set('svMode', m);
    applyMode();
    tab = m === 'bible' ? 'preach' : (['now', 'songs', 'bible', 'media', 'more'].includes(store.get('svTab')) ? store.get('svTab') : 'now');
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    render(true);
  }
  function applyMode() {
    document.body.classList.toggle('mode-bible', uiMode === 'bible' && !choosing);
    document.body.classList.toggle('choosing', choosing);
    $('modeName').textContent = uiMode === 'bible' ? 'Біблія' : uiMode === 'full' ? 'Повний' : '';
  }
  function renderChooser() {
    $('view').innerHTML = `<div class="chooser">
      <div class="ch-t">Як користуватись цим пультом?</div>
      <button class="choice${uiMode === 'bible' ? ' cur' : ''}" data-mode="bible"><span class="ci">${ic('book')}</span><span class="cx"><b>Проповідник: лише Біблія</b><span>Знайти місце й показати вірш на екрані. Великі кнопки, нічого зайвого. Добре для планшета на кафедрі.</span></span></button>
      <button class="choice${uiMode === 'full' ? ' cur' : ''}" data-mode="full"><span class="ci">${ic('presentation')}</span><span class="cx"><b>Повний пульт</b><span>Пісні, Біблія, презентації з нотатками для проповідника, фото, відео й музика.</span></span></button>
      <div class="cs">Вибір запам’ятається на цьому пристрої. Змінити його можна кнопкою вгорі праворуч.</div>
      ${uiMode ? `<button class="btn" id="bKeep">Залишити як є</button>` : ''}</div>`;
    $('view').querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { buzz(); setMode(b.dataset.mode); });
    if ($('bKeep')) $('bKeep').onclick = () => { choosing = false; applyMode(); render(true); };
  }

  // ---------- режим «Проповідник»: лише Біблія ----------
  let booksCache = null;
  async function loadBooks() {
    if (booksCache && booksCache.bible === S.bible) return booksCache;
    const r = await api({ cmd: 'books' }, true);
    if (r) booksCache = { ...r, bible: S.bible };
    return booksCache;
  }
  async function renderPreach() {
    const refs = recentRefs();
    const bk = booksCache && booksCache.bible === S.bible ? booksCache : null;
    const L = S.live.item && S.live.item.type === 'bible' ? S.live : null;
    let h = `<div class="pr-search"><input id="prQ" type="search" placeholder="Ів 3:16 або слова з вірша" enterkeyhint="go" autocomplete="off" autocorrect="off" autocapitalize="off"><button id="prGo">${ic('search')}Знайти</button></div>`;
    if (L && !S.hidden && !S.black) h += `<button class="pr-live" id="prLive"><span class="pl">На екрані</span><b>${esc(L.ref || L.label)}</b><span class="pr-open">Відкрити розділ ${ic('chev-right')}</span></button>`;
    if (refs.length) h += `<h2>${ic('history')}Нещодавні</h2><div class="pr-chips">${refs.map(r => `<button class="pr-chip" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div>`;
    if (!bk) h += '<div class="hint">Завантажую книги…</div>';
    else {
      const books = bk.books.map((b, i) => ({ ...b, i })).filter(b => b.n);
      const grp = (t, list) => list.length ? `<h2>${t}</h2><div class="pr-books">${list.map(b => `<button class="pr-book" data-b="${b.i}">${esc(b.short || b.name)}</button>`).join('')}</div>` : '';
      h += grp('Новий Завіт', books.filter(b => b.i >= 39)) + grp('Старий Завіт', books.filter(b => b.i < 39));
      h += `<div class="cs pr-tr">Переклад: ${esc(bk.name)}. Змінити його можна на комп’ютері.</div>`;
    }
    $('view').innerHTML = h;
    const go = async ref => {
      ref = (ref || '').trim(); if (!ref) return;
      buzz();
      const r = await api({ cmd: 'bible', ref });
      if (!r) return;
      const list = [ref, ...recentRefs().filter(x => x.toLowerCase() !== ref.toLowerCase())].slice(0, 8);
      try { localStorage.setItem('svRefs', JSON.stringify(list)); } catch {}
      push(r);
    };
    $('prGo').onclick = () => go($('prQ').value);
    $('prQ').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('prQ').blur(); go($('prQ').value); } };
    $('view').querySelectorAll('[data-r]').forEach(b => b.onclick = () => go(b.dataset.r));
    $('view').querySelectorAll('[data-b]').forEach(b => b.onclick = () => { buzz(); push({ chapters: true, book: +b.dataset.b }); });
    if ($('prLive')) $('prLive').onclick = () => openItem(S.live.item);
    if (!bk) { const r = await loadBooks(); if (r && tab === 'preach' && !stack.preach.length) render(false); }
  }
  function renderChapters(o) {
    const b = booksCache && booksCache.books[o.book];
    if (!b) { pop(); return; }
    let h = `<div class="bar"><button class="back" id="bBack">${ic('chev-left')}Назад</button><div class="bt"><b>${esc(b.name)}</b><span>оберіть розділ</span></div></div>`;
    h += `<div class="pr-chs">${Array.from({ length: b.n }, (_, k) => `<button class="pr-ch" data-c="${k + 1}">${k + 1}</button>`).join('')}</div>`;
    $('view').innerHTML = h;
    $('bBack').onclick = pop;
    $('view').querySelectorAll('[data-c]').forEach(x => x.onclick = async () => {
      buzz();
      const r = await api({ cmd: 'open', item: { type: 'bible', book: o.book, ch: +x.dataset.c } });
      if (r) push(r);
    });
  }

  // ---------- вкладка «Пісні» ----------
  let songQ = '', songRes = null, songT = null;
  function songRow(s) {
    const lr = S.live.item && S.live.item.type === 'song' && S.live.item.id === s.id;
    return `<button class="row${lr ? ' live' : ''}" data-song="${esc(s.id)}"><span class="ic">${s.num ? esc(s.num) : ic('music')}</span><span class="tx"><b>${esc(s.title)}</b>${s.author || s.book ? `<span>${esc(s.author || s.book)}</span>` : ''}</span>${ic('chev-right', 'chev')}</button>`;
  }
  function planRow(it, i) {
    const icn = { song: 'music', bible: 'book', text: 'text', media: 'image', pres: 'presentation' }[it.type] || 'list-plus';
    const lr = S.live.item && itemKey(S.live.item) === itemKey(it);
    return `<button class="row${lr ? ' live' : ''}" data-plan="${i}"><span class="ic">${ic(icn)}</span><span class="tx"><b>${esc(it.title)}</b></span>${ic('chev-right', 'chev')}</button>`;
  }
  async function renderSongs() {
    const v = $('view');
    if (!v.querySelector('#songQ')) {
      v.innerHTML = `<div class="search"><input id="songQ" type="search" placeholder="Назва, слова або №" enterkeyhint="search" autocomplete="off" autocorrect="off"></div><div id="songBody"></div>`;
      $('songQ').value = songQ;
      $('songQ').oninput = e => { songQ = e.target.value; clearTimeout(songT); songT = setTimeout(loadSongs, 220); };
    }
    if (songRes === null) await loadSongs(); else drawSongs();
  }
  async function loadSongs() {
    const r = await api({ cmd: 'songs', q: songQ }, true);
    songRes = r ? r.list : [];
    if (tab === 'songs' && !stack.songs.length) drawSongs();
  }
  function drawSongs() {
    const body = $('songBody'); if (!body) return;
    let h = '';
    if (!songQ.trim()) {
      if (S.pins.length) h += `<h2>${ic('pin')}Закріплені</h2><div class="list">${S.pins.map(songRow).join('')}</div>`;
      if (S.plan && S.plan.items.length) h += `<h2>${ic('plan')}${esc(S.plan.name)}</h2><div class="list">${S.plan.items.map(planRow).join('')}</div>`;
      h += `<h2>Усі пісні · ${S.songsTotal}</h2>`;
    } else h += `<h2>Знайдено: ${songRes.length}${songRes.length >= 80 ? '+' : ''}</h2>`;
    h += songRes.length ? `<div class="list">${songRes.map(songRow).join('')}</div>` : `<div class="hint">${songQ ? 'Нічого не знайдено' : 'Пісень ще немає'}</div>`;
    body.innerHTML = h;
    body.querySelectorAll('[data-song]').forEach(b => b.onclick = () => openItem({ type: 'song', id: b.dataset.song }));
    body.querySelectorAll('[data-plan]').forEach(b => b.onclick = () => openItem(S.plan.items[+b.dataset.plan]));
  }

  function renderResults(o) {
    let h = `<div class="bar"><button class="back" id="bBack">${ic('chev-left')}Назад</button><div class="bt"><b>${esc(o.title)}</b><span>знайдено ${o.results.length}</span></div></div>`;
    h += o.results.length ? `<div class="list">${o.results.map((x, i) => `<button class="row res${i === 0 ? ' best' : ''}" data-r="${i}"><span class="tx"><b>${esc(x.ref)}${x.via ? ` <small>· ${esc(x.via)}</small>` : ''}</b><span class="snip">${x.h}</span></span>${ic('chev-right', 'chev')}</button>`).join('')}</div>`
      : '<div class="hint">Нічого не знайдено. Спробуйте менше слів або інші — головні з цитати.</div>';
    $('view').innerHTML = h;
    $('bBack').onclick = pop;
    $('view').querySelectorAll('[data-r]').forEach(b => b.onclick = async () => {
      const x = o.results[+b.dataset.r];
      const r = await api({ cmd: 'open', item: { type: 'bible', book: x.b, ch: x.ch }, sel: [x.v, x.v] });
      if (r) push(r);
    });
  }

  // ---------- вкладка «Біблія» ----------
  const recentRefs = () => { try { return JSON.parse(localStorage.getItem('svRefs') || '[]'); } catch { return []; } };
  function renderBible() {
    const refs = recentRefs();
    $('view').innerHTML = `<div class="search"><input id="refQ" type="search" placeholder="Ів 3:16 або слова з цитати" enterkeyhint="go" autocomplete="off" autocorrect="off" autocapitalize="off"><button id="refGo">Знайти</button></div>
      <div class="chips">${['Ів 3:16', 'Пс 23', 'Рим 8:28', '1 Кор 13', 'Мт 5', 'Флп 4:13'].map(r => `<button class="chip" data-r="${r}">${r}</button>`).join('')}</div>
      ${refs.length ? `<h2>${ic('history')}Нещодавні</h2><div class="list">${refs.map(r => `<button class="row" data-r="${esc(r)}"><span class="ic">${ic('book')}</span><span class="tx"><b>${esc(r)}</b></span>${ic('chev-right', 'chev')}</button>`).join('')}</div>` : ''}
      <div class="hint" style="padding-top:18px">Напишіть місце (Ів 3:16) — відкриється розділ з підсвіченим віршем.<br>Не знаєте місця? Напишіть слова з цитати — знайду навіть сказане своїми словами чи російською.<br>«Мт 5 лагідні» — шукаю лише в 5-му розділі Матвія.</div>`;
    const go = async ref => {
      ref = (ref || '').trim(); if (!ref) return;
      const r = await api({ cmd: 'bible', ref });
      if (!r) return;
      const list = [ref, ...recentRefs().filter(x => x.toLowerCase() !== ref.toLowerCase())].slice(0, 8);
      try { localStorage.setItem('svRefs', JSON.stringify(list)); } catch {}
      push(r);
    };
    $('refGo').onclick = () => go($('refQ').value);
    $('refQ').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('refQ').blur(); go($('refQ').value); } };
    $('view').querySelectorAll('[data-r]').forEach(b => b.onclick = () => go(b.dataset.r));
  }

  // ---------- вкладка «Медіа» ----------
  let mediaList = null, mediaLoading = false;
  async function renderMedia() {
    let h = '';
    if (S.pres.length) h += `<h2>${ic('presentation')}Презентації</h2><div class="list">${S.pres.map(p => {
      const lr = S.live.key === 'pres:' + p.id;
      return `<button class="row${lr ? ' live' : ''}" data-pres="${esc(p.id)}"><span class="ic" style="width:64px;height:36px;background:#000;border-radius:6px;overflow:hidden"><img src="${esc(p.th)}" style="width:100%;height:100%;object-fit:contain" alt=""></span><span class="tx"><b>${esc(p.name)}</b><span>${p.n} слайдів${lr ? ' · на екрані' : ''}</span></span>${ic('chev-right', 'chev')}</button>`;
    }).join('')}</div>`;
    h += `<h2>${ic('images')}Фото й відео<span class="sp"></span>${S.loop.n ? `<button class="chip" id="bLoop">${S.loop.running ? 'Зупинити слайд-шоу' : 'Слайд-шоу по колу'}</button>` : ''}</h2>`;
    if (mediaList === null || mediaList.n !== S.mediaCount || (S.mediaRev && mediaList.rev !== S.mediaRev)) {
      h += '<div class="hint">Завантажую…</div>';
      if (!mediaLoading) { mediaLoading = true; api({ cmd: 'media' }, true).then(r => { mediaLoading = false; mediaList = { n: S.mediaCount, rev: r ? r.rev : '', list: r ? r.list : [] }; if (tab === 'media' && !stack.media.length) render(false); }); }
    } else if (!mediaList.list.length) h += '<div class="hint">Фото й відео ще немає. Додайте їх на пульті у вкладці «Медіа».</div>';
    else {
      const lr = S.live.key === 'media' ? [S.live.index, S.live.end] : null;
      h += `<div class="grid">${mediaList.list.map((m, i) => `<button class="tile${lr && i === lr[0] ? ' live' : ''}" data-m="${i}">${m.th ? `<img loading="lazy" src="${esc(m.th)}" alt="">` : `<div class="txt">${esc(m.name || 'Оголошення')}</div>`}${m.kind === 'video' ? `<span class="kind">${ic('video')}</span>` : ''}</button>`).join('')}</div>`;
    }
    if (!S.pres.length && mediaList && !mediaList.list.length) h = `<div class="hint">${ic('images')}Тут з’являться фото, відео й презентації, які ви додали на пульті.</div>`;
    $('view').innerHTML = h;
    $('view').querySelectorAll('[data-pres]').forEach(b => b.onclick = () => openItem({ type: 'pres', id: b.dataset.pres }));
    $('view').querySelectorAll('[data-m]').forEach(b => b.onclick = () => { const i = +b.dataset.m; show({ type: 'media' }, i, i, (mediaList.list[i] || {}).id); });
    if ($('bLoop')) $('bLoop').onclick = () => api({ cmd: 'loop' });
  }

  // ---------- вкладка «Ще» ----------
  function renderMore() {
    $('view').innerHTML = `
      <div class="card"><div class="ct">Свій текст на екран</div><textarea id="freeText" placeholder="Наприклад: оголошення, привітання, тема проповіді…"></textarea>
        <div class="cs">Порожній рядок ділить текст на кілька слайдів.</div><button class="btn primary" id="bText">${ic('play')}Показати на екрані</button></div>
      <div class="card"><div class="ct">Зворотний відлік до початку</div><div class="btns">${[3, 5, 10, 15].map(m => `<button class="btn grow" data-cd="${m}">${m} хв</button>`).join('')}</div>
        ${S.live.special ? `<button class="btn live" id="bStop2">${ic('square')}Зупинити відлік / слайд-шоу</button>` : ''}</div>
      ${S.music && S.music.n ? `<div class="card"><div class="ct">Фонова музика</div><div class="cs">${S.music.playing ? '▶ ' + esc(S.music.name) : S.music.name ? 'Пауза · ' + esc(S.music.name) : 'Не грає'}</div>
        <div class="btns"><button class="btn grow${S.music.playing ? ' live' : ' primary'}" id="muPlay">${ic(S.music.playing ? 'pause' : 'play')}${S.music.playing ? 'Пауза' : 'Грати'}</button><button class="btn" id="muNext">${ic('skip-forward')}</button><button class="btn grow" id="muFade"${S.music.playing ? '' : ' disabled'}>${ic('fade')}Плавно стоп</button></div>
        <div class="btns"><button class="btn grow" id="muVd">${ic('volume')}Тихіше</button><span class="cs" style="align-self:center;min-width:44px;text-align:center">${S.music.vol}%</span><button class="btn grow" id="muVu">${ic('volume')}Гучніше</button></div></div>` : ''}
      <div class="card"><div class="ct">Екран</div><div class="btns"><button class="btn grow" id="mHide">${ic(S.hidden ? 'eye' : 'eye-off')}${S.hidden ? 'Показати знову' : 'Сховати слова'}</button><button class="btn grow" id="mBlack">${ic(S.black ? 'sun' : 'power')}${S.black ? 'Увімкнути' : 'Вимкнути екран'}</button></div>
        <div class="cs">«Сховати» прибирає слова, але фон лишається. «Вимкнути» робить екран повністю чорним.</div></div>
      <div class="cs" style="text-align:center;color:var(--faint);font-size:12px;margin-top:14px">Світильник · міні-пульт. Змінювати пісні й налаштування можна лише на комп’ютері.</div>`;
    const ft = $('freeText'); ft.value = sessionStorage.getItem('svText') || '';
    ft.oninput = () => sessionStorage.setItem('svText', ft.value);
    $('bText').onclick = async () => { if (!ft.value.trim()) return toast('Напишіть текст', true); buzz(); if (await api({ cmd: 'text', text: ft.value })) toast('На екрані'); };
    $('view').querySelectorAll('[data-cd]').forEach(b => b.onclick = async () => { buzz(); if (await api({ cmd: 'countdown', min: +b.dataset.cd })) toast('Відлік запущено'); });
    if ($('bStop2')) $('bStop2').onclick = () => api({ cmd: 'stop' });
    const mu = (action, extra) => () => { buzz(); api({ cmd: 'music', action, ...extra }); };
    if ($('muPlay')) { $('muPlay').onclick = mu('toggle'); $('muNext').onclick = mu('next'); $('muFade').onclick = mu('fade'); $('muVd').onclick = mu('vol', { d: -1 }); $('muVu').onclick = mu('vol', { d: 1 }); }
    $('mHide').onclick = () => { buzz(); api({ cmd: 'hide' }); };
    $('mBlack').onclick = () => { buzz(); api({ cmd: 'black' }); };
  }

  // ---------- запуск ----------
  window.hydrateIcons();
  $('bPrev').onclick = () => { buzz(); api({ cmd: 'prev' }); };
  $('bNext').onclick = () => { buzz(); api({ cmd: 'next' }); };
  $('bHide').onclick = () => { buzz(); api({ cmd: 'hide' }); };
  $('bBlack').onclick = () => { buzz(); api({ cmd: 'black' }); };
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => setTab(b.dataset.tab));
  const top = document.getElementById('top');
  const setBig = big => { top.classList.toggle('big', big); try { localStorage.setItem('svBig', big ? '1' : ''); } catch {} setTimeout(drawScreen, 220); };
  $('btnMini').onclick = () => setBig(!top.classList.contains('big'));
  $('btnMode').onclick = () => { buzz(); choosing = true; applyMode(); render(true); };
  $('screen').onclick = () => setBig(!top.classList.contains('big'));
  try { if (localStorage.getItem('svBig')) top.classList.add('big'); } catch {}
  window.addEventListener('resize', () => drawScreen());
  applyNotes();
  if (uiMode) setMode(uiMode); else applyMode();
  render(true);
  connect();
})();
