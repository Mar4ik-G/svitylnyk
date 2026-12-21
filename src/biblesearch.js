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
    return { words, stems: words.map(stem), phrase: fold(q) };
  }

  // індекс перекладу будуємо один раз
  const indexCache = new WeakMap();
  function indexOf(bible) {
    let idx = indexCache.get(bible);
    if (idx) return idx;
    idx = [];
    bible.books.forEach((bk, b) => (bk.chapters || []).forEach((ch, c) => ch.forEach((t, v) => {
      if (!t) return;
      const f = fold(t);
      idx.push({ b, c, v, f, toks: f.split(' ') });
    })));
    indexCache.set(bible, idx);
    return idx;
  }

  function scoreVerse(e, Q) {
    const n = Q.stems.length;
    if (!n) return 0;
    let hit = 0, order = 0, lastPos = -1;
    const used = new Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      const s = Q.stems[i], w = Q.words[i];
      for (let p = 0; p < e.toks.length; p++) {
        const t = e.toks[p];
        if (t.startsWith(s) || (t.length >= 4 && w.startsWith(t) && t.length >= w.length - 2)) {
          used[i] = p; hit++;
          if (p > lastPos) { if (lastPos >= 0) order++; lastPos = p; }
          break;
        }
      }
    }
    const need = n <= 2 ? n : Math.ceil(n * 0.6);
    if (hit < need) return 0;
    let score = hit / n + order * 0.04;
    if (n >= 2 && e.f.includes(Q.phrase)) score += 0.5;               // точна фраза
    // близькість знайдених слів одне до одного
    const pos = used.filter(p => p >= 0);
    if (pos.length >= 2) { const span = Math.max(...pos) - Math.min(...pos) + 1; score += Math.max(0, 0.2 - (span - pos.length) * 0.02); }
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

  /**
   * Пошук. bibles — [{ id, bible, lxxPsalms }], перший — переклад для показу.
   * scope — { book, chapter } (обидва з 0/1 як у даних: book — індекс, chapter — номер з 1) або null.
   * prefer — індекс книги, якій трохи надати перевагу (якщо назвали лише книгу).
   */
  function search(q, bibles, opts = {}) {
    const Q = queryWords(q);
    if (!Q.stems.length) return { words: Q.words, results: [] };
    const scope = opts.scope || null, limit = opts.limit || 60;
    const best = new Map();
    for (const { id, bible, lxxPsalms } of bibles) {
      const idx = indexOf(bible);
      for (const e of idx) {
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
    const results = [...best.values()].sort((a, b) => b.score - a.score || a.b - b.b || a.c - b.c || a.v - b.v).slice(0, limit);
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
