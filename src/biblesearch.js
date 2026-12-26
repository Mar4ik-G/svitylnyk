// Розумний пошук у Біблії: за словами цитати, з неточністю, в усіх перекладах.
// • «складання» літер: і/ї/и/ы/й → и, є/е/э/ё → е, ґ → г, апострофи й ь/ъ прибираємо —
//   тож знаходить і старий правопис Куліша, і схожі російські слова, і дрібні описки;
// • кожне слово порівнюємо за основою (початком слова) — відмінки й часи не заважають;
// • слова можна писати в будь-якому порядку, частину можна пропустити;
// • «Мт 5 лагідні» — шукає лише в 5-му розділі Матвія.
(function (root) {
  'use strict';
  const FOLD = { 'і': 'и', 'ї': 'и', 'ы': 'и', 'й': 'и', 'є': 'е', 'э': 'е', 'ё': 'е', 'ґ': 'г', 'ь': '', 'ъ': '', "'": '', '’': '', 'ʼ': '', '`': '', '´': '' };
  const fold = s => String(s || '').toLowerCase().replace(/[іїыйєэёґьъ'’ʼ`´]/g, c => FOLD[c]).replace(/[^a-zа-я0-9]+/g, ' ').trim();
  // службові слова — у цитаті їх часто міняють або пропускають
  const STOP = new Set('и а в у на з зи из от вид до по за не ни що чтобо щоб чтоб бо как як так то же ж ли би б со ко к о об про при для но але та ты ти ви вы мы ми он вин она вона они вони его иого ее им ним нам вам их це се это сеи сие тои той цеи цьому есть е был був была було были були буде будет'.split(' ').map(fold));
  const stem = w => w.length <= 4 ? w : w.slice(0, Math.max(4, Math.ceil(w.length * 0.7)));

  function queryWords(q) {
    const all = fold(q).split(' ').filter(w => w.length >= 2 && !/^\d+$/.test(w));
    const main = all.filter(w => !STOP.has(w));
    const words = (main.length ? main : all).slice(0, 12);
    const stems = words.map(stem);
    // у тексті перед кожним словом пробіл, тож « основа» — це слово, що з неї починається.
    // Коротке слово цілком: у запиті «дорога», у вірші «доро» (на дві літери коротше, але не менше чотирьох)
    const cut = words.map((w, i) => { const t = w.slice(0, -2); return t.length >= 4 && t.length < stems[i].length ? ` ${t} ` : ''; });
    return { words, stems, phrase: fold(q), starts: stems.map(s => ' ' + s), cut };
  }

  // Індекс перекладу будуємо один раз: вірші і словник «слово → у яких віршах».
  // Завдяки словнику оцінюємо не всі 31 тисячу віршів, а лише ті, де є досить слів запиту.
  const indexCache = new WeakMap();
  function indexOf(bible) {
    let idx = indexCache.get(bible);
    if (idx) return idx;
    const verses = [], places = new Map();
    bible.books.forEach((bk, b) => (bk.chapters || []).forEach((ch, c) => ch.forEach((t, v) => {
      if (!t) return;
      const n = verses.length, words = fold(t).split(' ');
      verses.push({ b, c, v, t });
      for (const w of words) { const p = places.get(w); if (!p) places.set(w, [n]); else if (p[p.length - 1] !== n) p.push(n); }
    })));
    const vocab = [...places.keys()].sort(), Refs = verses.length < 65536 ? Uint16Array : Uint32Array;
    idx = { verses, vocab, places: vocab.map(w => Refs.from(places.get(w))), hits: new Uint8Array(verses.length), last: new Uint8Array(verses.length) };
    indexCache.set(bible, idx);
    return idx;
  }
  // перше слово словника, не менше за s
  function lowerBound(vocab, s) { let a = 0, z = vocab.length; while (a < z) { const m = (a + z) >> 1; if (vocab[m] < s) a = m + 1; else z = m; } return a; }

  const enough = n => n <= 2 ? n : Math.ceil(n * 0.6);   // скільки слів запиту має бути у вірші
  function* candidates({ verses, vocab, places, hits, last }, Q) {
    hits.fill(0); last.fill(0);
    const mark = (k, i) => { for (const n of places[k]) if (last[n] !== i + 1) { last[n] = i + 1; hits[n]++; } };
    Q.stems.forEach((s, i) => {
      for (let k = lowerBound(vocab, s); k < vocab.length && vocab[k].startsWith(s); k++) mark(k, i);
      const w = Q.cut[i].trim(), k = w ? lowerBound(vocab, w) : -1;
      if (w && vocab[k] === w) mark(k, i);
    });
    const need = enough(Q.stems.length);
    for (let n = 0; n < hits.length; n++) if (hits[n] >= need) yield verses[n];
  }

  function scoreVerse(e, Q) {
    const n = Q.starts.length;
    if (n === 1) return 1;                       // одне слово: усі знайдені вірші рівні
    const f = ` ${fold(e.t)} `;
    let hit = 0, order = 0, last = -1, lo = Infinity, hi = -1;
    for (let i = 0; i < n; i++) {
      let p = f.indexOf(Q.starts[i]);
      if (Q.cut[i]) { const k = f.indexOf(Q.cut[i]); if (k >= 0 && (p < 0 || k < p)) p = k; }
      if (p < 0) continue;
      hit++;
      if (p > last) { if (last >= 0) order++; last = p; }
      if (p < lo) lo = p; if (p > hi) hi = p;
    }
    if (hit < enough(n)) return 0;
    let score = hit / n + order * 0.04;
    if (f.includes(Q.phrase)) score += 0.5;               // точна фраза
    // близькість знайдених слів одне до одного
    if (hit >= 2) { let span = 1; for (let p = f.indexOf(' ', lo + 1); p >= 0 && p <= hi; p = f.indexOf(' ', p + 1)) span++; score += Math.max(0, 0.2 - (span - hit) * 0.02); }
    return score;
  }

  // Синодальний переклад нумерує більшість псалмів за грецькою традицією — переводимо на звичну
  function synodalPsalmToHebrew(c) {   // c — номер розділу з 1
    if (c <= 8) return c;
    if (c === 9) return 9;
    if (c <= 112) return c + 1;
    if (c === 113) return 114;
    if (c === 114 || c === 115) return 116;
    if (c <= 145) return c + 1;
    if (c === 146 || c === 147) return 147;
    return c;
  }

  function hebrewPsalmToSynodal(c) {
    if (c <= 8) return c;
    if (c === 9 || c === 10) return 9;
    if (c <= 113) return c - 1;
    if (c === 114 || c === 115) return 113;
    if (c === 116) return 114;
    if (c <= 146) return c - 1;
    if (c === 147) return 146;
    return c;
  }

  const OWN = 0.35;   // на стільки точнішим має бути чужий збіг, щоб стати перед своїми; більше — вже гірше знаходяться цитати

  /**
   * Пошук. bibles — [{ id, bible, lxxPsalms }], перший — переклад для показу: його збіги йдуть першими.
   * Перед ними стає лише те місце, яке в іншому перекладі збіглося помітно точніше: цитату могли читати з нього.
   * scope — { book, chapter } (обидва з 0/1 як у даних: book — індекс, chapter — номер з 1) або null.
   * prefer — індекс книги, якій трохи надати перевагу (якщо назвали лише книгу).
   */
  function search(q, bibles, opts = {}) {
    const Q = queryWords(q);
    if (!Q.stems.length) return { words: Q.words, results: [] };
    const scope = opts.scope || null, limit = opts.limit || 60;
    const best = new Map();
    for (const { id, bible, lxxPsalms } of bibles) {
      for (const e of candidates(indexOf(bible), Q)) {
        let c = e.c + 1;
        if (lxxPsalms && e.b === 18) c = synodalPsalmToHebrew(c);
        if (scope && (e.b !== scope.book || (scope.chapter && c !== scope.chapter))) continue;
        let s = scoreVerse(e, Q);
        if (!s) continue;
        const key = e.b + ':' + c + ':' + e.v;
        if (opts.boost && opts.boost.has(key)) s += 0.15;     // вже показували раніше — проповідники повторюються
        const cur = best.get(key);
        if (!cur || s > cur.score + 1e-9) best.set(key, { b: e.b, c, v: e.v, score: s, via: id, own: cur ? cur.own : false });
        if (id === bibles[0].id) best.get(key).own = true;
      }
    }
    const found = [...best.values()], top = found.reduce((m, x) => x.own ? Math.max(m, x.score) : m, 0);
    const group = x => x.own ? 1 : x.score > top + OWN ? 0 : 2;   // помітно точніші чужі → свої → решта
    const results = found.sort((a, b) => group(a) - group(b) || b.score - a.score || a.b - b.b || a.c - b.c || a.v - b.v).slice(0, limit);
    return { words: Q.words, stems: Q.stems, results };
  }

  // підсвітити знайдені слова в тексті вірша (HTML)
  function highlight(text, stems, escFn) {
    const parts = String(text).split(/([^\p{L}\p{N}'’ʼ]+)/u);
    return parts.map(p => {
      const f = fold(p);
      const hit = f && stems.some(s => f.startsWith(s) || (f.length >= 4 && s.startsWith(f)));
      return hit ? `<mark>${escFn(p)}</mark>` : escFn(p);
    }).join('');
  }

  const api = { fold, stem, queryWords, search, highlight, indexOf, synodalPsalmToHebrew, hebrewPsalmToSynodal };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BibleSearch = api;
})(typeof window !== 'undefined' ? window : globalThis);
