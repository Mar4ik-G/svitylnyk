// Яке місце з Біблії переказують. На відміну від пошуку за точними словами (biblesearch.js), вірш тут — це слова
// з УСІХ перекладів разом: проповідник каже «запитали», в одному перекладі «сказали», в іншому «запитали» — збіг є.
// Рідкісні слова («притчами») важать більше за часті («сказав»).
(function (root) {
  'use strict';
  const BS = root.BibleSearch || require('./biblesearch.js');
  const STOP = new Set(BS.fold('і а в у на з зі із от від до по за не ні що щоб бо як так то же ж чи би б та але ти ви ми він вона вони воно його її їх їм йому їй нам вам нас вас мене мені тебе тобі себе собі я це цей ця ці того тому тим той тая тієї цього цьому цим є був була було були буде будуть бути для про при коли якщо або вже ще тільки лише дуже там тут де хто кого кому який яка яке які якого якої свій своє своя свої свого свою все всі всіх весь вся один одна ось от ну отже такий така таке такі потім тоді можна треба може между и в на с со из от до по за не ни что чтобы ибо как так же ли бы но или когда если он она они оно его ее их им ему ей мы вы ты я это этот эта эти тот та те тех был была было были будет для при уже еще только очень кто который которая которые свой свое своя свои все всех там тут где вот ну чем чему').split(' '));
  const END = /(?:уватися|ування|ення|ання|иння|ами|ями|ови|еви|ого|его|ому|ему|ими|ыми|ють|уть|ають|аеш|яеш|уеш|иеш|еш|иш|ите|аите|имо|емо|ешь|ать|ять|ить|али|яли|или|ила|ала|яла|ов|ев|ив|ав|яв|ли|ла|ло|ти|ть|ою|ею|ах|ях|ам|ям|ом|ем|им|их|ии|иу|ут|ют|ат|ят|ит|ет|ую|юю|ае|яе|уе|ия|ие|ию|у|ю|а|я|и|е|о)$/;
  // у перекладах і в розмові це те саме
  const SAME = {}; ['розмовляти промовляти говорити мовити мовляти', 'запитати спитати питати', 'загинути згинути', 'човен човна', 'мати матиму матимеш матиме матимуть'].forEach(l => { const ks = l.split(' ').map(w => key(BS.fold(w))); ks.forEach(k => { SAME[k] = ks[0]; }); });
  function key(w) {
    if (w.length > 5) w = w.replace(/(?:ся|сь)$/, '');
    for (let k = 0; k < 2; k++) { const s = w.replace(END, ''); if (s.length < 3 || s === w) break; w = s; }
    w = w.slice(0, 6);
    return SAME[w] || w;
  }
  // що розпізнавання часто чує замість біблійного слова
  const HEARD = [[/(^| )при ч(?:ому|им|ом)(?= |$)/g, '$1притчами']];
  const fixHeard = t => HEARD.reduce((s, [a, b]) => s.replace(a, b), BS.fold(t));
  const keys = t => BS.fold(t).split(' ').filter(w => w.length > 1 && !STOP.has(w) && !/^\d/.test(w)).map(key);

  function build(bibles) {
    const vid = new Map(), V = [], post = new Map();
    bibles.forEach(({ bible, lxxPsalms }, t) => bible.books.forEach((bk, b) => (bk.chapters || []).forEach((ch, ci) => ch.forEach((text, v) => {
      if (!text || text.startsWith('(у джерелі')) return;
      const c = lxxPsalms && b === 18 ? BS.synodalPsalmToHebrew(ci + 1) : ci + 1, id = b * 1e6 + c * 1e3 + v;
      let n = vid.get(id); if (n == null) { n = V.length; vid.set(id, n); V.push({ b, c, v, t: [] }); }
      const ks = [...new Set(keys(text))]; V[n].t.push(ks);
      for (const k of ks) { let p = post.get(k); if (!p) post.set(k, p = []); if (p[p.length - 1] !== n) p.push(n); }
    }))));
    for (const [k, p] of post) post.set(k, Int32Array.from(new Set(p)));
    const N = V.length, idf = k => { const p = post.get(k); return p ? Math.log(N / p.length) : 0; };
    for (const v of V) v.w = v.t.map(ks => ks.reduce((s, k) => s + idf(k), 0));
    const byStart = new Map(); for (const k of post.keys()) { const s = k.slice(0, 2); if (!byStart.has(s)) byStart.set(s, []); byStart.get(s).push(k); }
    return { fuzzy: new Map(), byStart, V, post, idf, N, acc: new Float32Array(N), cnt: new Uint8Array(N) };
  }

  function near(a, b, max) {   // відстань Левенштейна, не більша за max
    if (Math.abs(a.length - b.length) > max) return false;
    let p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; }
    return p[b.length] <= max;
  }
  // слова, якого немає в жодному перекладі, розпізнавання могло недочути («пречами» — «притчами»)
  function guess(ix, k) {
    if (k.length < 4) return [];
    let g = ix.fuzzy.get(k); if (g) return g;
    g = [];
    for (const x of ix.byStart.get(k.slice(0, 2)) || []) if (x.length >= 4 && x[x.length - 1] === k[k.length - 1] && near(k, x, k.length > 4 ? 1 : 2) && ix.post.get(x).length >= 5) g.push(x);
    ix.fuzzy.set(k, g); return g;
  }

  // Найкращий вірш для кожного вікна слів. score росте і від кількості рідкісних слів, і від того, яка частина вікна й вірша збіглася
  function match(ix, text, sizes = [5, 7, 10, 14]) {
    const all = keys(fixHeard(text)), best = new Map();
    for (const size of sizes) for (let i = 0; i === 0 || i + size <= all.length; i++) {
      const w = [...new Set(all.slice(i, i + size))]; if (w.length < 3) continue;
      const touched = []; let total = 0;
      for (const k of w) {
        const p = ix.post.get(k), x = p ? ix.idf(k) : 0; total += x || 6;
        if (!p) {
          const seen = new Set();
          for (const g of guess(ix, k)) for (const n of ix.post.get(g)) if (!seen.has(n)) { seen.add(n); if (!ix.cnt[n]) touched.push(n); ix.acc[n] += ix.idf(g) * 0.6; ix.cnt[n]++; }
          continue;
        }
        if (p.length > 6000) continue;
        for (const n of p) { if (!ix.cnt[n]) touched.push(n); ix.acc[n] += x; ix.cnt[n]++; }
      }
      for (const n of touched) {
        const m = ix.acc[n], c = ix.cnt[n]; ix.acc[n] = 0; ix.cnt[n] = 0;
        if (c < 3) continue;
        const v = ix.V[n], q = m / total;
        if (q < 0.4) continue;
        let cov = 0; for (let t = 0; t < v.t.length; t++) { let s = 0; for (const k of v.t[t]) if (w.includes(k)) s += ix.idf(k); cov = Math.max(cov, s / (v.w[t] || 1)); }
        const score = m * q * Math.sqrt(Math.min(1, cov + 0.1)), o = best.get(n);
        if (!o || score > o.score) best.set(n, { k: n, b: v.b, c: v.c, v: v.v, score, m, q, cov, n: c });
      }
    }
    return [...best.values()].sort((a, b) => b.score - a.score).slice(0, 8);
  }
  const MIN = 9;   // звичайна мова набирає до ~7,5
  const sure = x => x.score >= MIN || (x.n >= 5 && x.score >= 6.5);   // п'ять змістових слів з одного вірша — вже не випадковість
  // паралельні місця (Мт 13:15 і Дії 28:27): у якомусь перекладі майже ті самі слова
  function parallel(ix, a, b) {
    const A = ix.V[a.k], B = ix.V[b.k];
    return A.t.some(x => B.t.some(y => { let s = 0, u = 0; const Y = new Set(y); for (const k of x) { const w = ix.idf(k); u += w; if (Y.has(k)) { s += w; Y.delete(k); } } for (const k of Y) u += ix.idf(k); return s / (u || 1) > 0.5; }));
  }
  // найімовірніші місця у щойно сказаному; before — кінець попередньої фрази (цитату могла розірвати пауза)
  function suggest(ix, text, before = '') {
    const old = before ? match(ix, before) : [];
    const r = match(ix, (before + ' ' + text).trim())
      .filter(x => x.score >= 5 && !old.some(o => o.b === x.b && o.c === x.c && o.v === x.v && o.score >= x.score - 0.01));
    if (!r.length || !sure(r[0])) return [];
    return r.filter((x, i) => !i || (sure(x) && x.score >= r[0].score * 0.7) || parallel(ix, r[0], x)).slice(0, 3);
  }
  const api = { build, match, suggest, keys };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QuoteIndex = api;
})(typeof self !== 'undefined' && self.BibleSearch ? self : globalThis);
