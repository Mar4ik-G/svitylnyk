// Порядок слайдів презентації: сторінки ('p0', 'p1', …) і місця з Біблії (їхні id) одним списком.
// p.order — масив таких «жетонів». Старі дані (до 2.4) його не мали: місця стояли за полем after
// («після сторінки №»), тож порядок відтворюємо саме так. Поле after оновлюємо й далі —
// щоб старіша версія програми теж поставила вірші приблизно туди ж.
(function (root) {
  'use strict';
  const isPage = t => /^p\d+$/.test(t);
  const pageOf = t => +t.slice(1);

  // порядок за старими правилами: сторінки по черзі, вставки — після сторінки after
  function legacyOrder(p) {
    const n = p.pages.length, ins = p.inserts || [], out = [];
    const at = x => Math.max(0, Math.min(n, x.after | 0));
    for (let i = 0; i <= n; i++) {
      for (const x of ins) if (at(x) === i) out.push(x.id);
      if (i < n) out.push('p' + i);
    }
    return out;
  }

  // привести p.order до ладу: кожна сторінка й кожна вставка рівно один раз
  function ensure(p) {
    const n = p.pages.length, ins = p.inserts || [];
    const ids = new Set(ins.map(x => x.id));
    if (!Array.isArray(p.order) || !p.order.length) { p.order = legacyOrder(p); return p.order; }
    const seen = new Set(), out = [];
    for (const t of p.order) {
      if (typeof t !== 'string' || seen.has(t)) continue;
      if (isPage(t) ? pageOf(t) < n : ids.has(t)) { seen.add(t); out.push(t); }
    }
    // сторінки, яких бракує, — у кінець за номером
    for (let i = 0; i < n; i++) if (!seen.has('p' + i)) { seen.add('p' + i); out.push('p' + i); }
    // вставки, яких бракує, — після «своєї» сторінки, як раніше
    for (const x of ins) {
      if (seen.has(x.id)) continue;
      const a = Math.max(0, Math.min(n, x.after | 0));
      const k = a === 0 ? -1 : out.indexOf('p' + (a - 1));
      out.splice(k + 1, 0, x.id); seen.add(x.id);
    }
    p.order = out;
    return out;
  }

  // after для кожної вставки = скільки сторінок стоїть перед нею (сумісність зі старими версіями)
  function syncAfter(p) {
    const order = ensure(p);
    let pages = 0; const pos = new Map();
    for (const t of order) { if (isPage(t)) pages++; else pos.set(t, pages); }
    for (const x of p.inserts || []) if (pos.has(x.id)) x.after = pos.get(x.id);
  }

  // перенести жетон tok так, щоб він став перед target (target = null — у кінець)
  function moveBefore(p, tok, target) {
    const order = ensure(p);
    const from = order.indexOf(tok);
    if (from < 0 || tok === target) return false;
    const before = order.slice();
    order.splice(from, 1);
    let to = target == null ? order.length : order.indexOf(target);
    if (to < 0) to = order.length;
    order.splice(to, 0, tok);
    if (order.every((t, i) => t === before[i])) return false;
    syncAfter(p);
    return true;
  }
  // перенести після target
  function moveAfter(p, tok, target) {
    const order = ensure(p);
    if (tok === target) return false;
    const i = order.indexOf(target);
    if (i < 0) return false;
    let next = null;
    for (let k = i + 1; k < order.length; k++) if (order[k] !== tok) { next = order[k]; break; }
    return moveBefore(p, tok, next);
  }
  // на крок назад/вперед (dir = -1 / 1)
  function step(p, tok, dir) {
    const order = ensure(p);
    const i = order.indexOf(tok);
    if (i < 0) return false;
    const j = i + dir;
    if (j < 0 || j >= order.length) return false;
    return dir < 0 ? moveBefore(p, tok, order[j]) : moveAfter(p, tok, order[j]);
  }
  // нова вставка id: після жетона afterTok, або на початок (afterTok = '^'), або в кінець (null)
  function placeNew(p, id, afterTok) {
    const order = ensure(p);
    const old = order.indexOf(id); if (old >= 0) order.splice(old, 1);
    let k;
    if (afterTok === '^') k = 0;
    else if (afterTok == null) k = order.length;
    else { const i = order.indexOf(afterTok); k = i < 0 ? order.length : i + 1; }
    order.splice(k, 0, id);
    syncAfter(p);
  }
  // номер сторінки в поточному порядку (1, 2, 3… — як бачить оператор)
  function pageNumbers(p) {
    const m = new Map(); let k = 0;
    for (const t of ensure(p)) if (isPage(t)) m.set(pageOf(t), ++k);
    return m;
  }
  // жетон, до якого належить слайд зі списку (усі вірші одного місця — один жетон)
  const tokenOf = s => s ? (s.insId || s.uid) : null;

  const api = { isPage, legacyOrder, ensure, syncAfter, moveBefore, moveAfter, step, placeNew, pageNumbers, tokenOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PresOrder = api;
})(typeof window !== 'undefined' ? window : globalThis);
