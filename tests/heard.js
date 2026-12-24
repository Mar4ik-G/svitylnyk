// Для listen.js і listen-web.js: записує в window.__heard кожну нову підказку («Від Івана 3:16 ref»), навіть якщо її потім витіснили інші.
module.exports = `window.__heard = []; { let items = listen.items; const seen = new Set();
  Object.defineProperty(listen, 'items', { configurable: true, get: () => items, set(list) {
    items = list; const x = list[0];
    if (x && !seen.has(x.id)) { seen.add(x.id); __heard.push(x.ref + ' ' + x.how); }
  } }); }`;
