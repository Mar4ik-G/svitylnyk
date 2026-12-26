// Імпорт перекладу Біблії з файлу: наш JSON, XML Zefania, USFX чи OSIS (eBible.org, CrossWire)
// JSON bolls.life (плаский список віршів) і текст «вірш на рядок» (VPL з eBible.org: «GEN 1:1 Текст»).
// Результат — { name, books: [66 × { name, chapters: [[вірші]] }], numbering?, license?, merged? }.
// merged — переклад об'єднує вірші: порожній вірш є частиною попереднього.
// Неканонічні книги пропускаємо. Псалми з нумерацією Септуаґінти (як у Синодальному) позначаємо numbering: 'lxx'.
(function () {
  'use strict';
  const UK = ['Буття', 'Вихід', 'Левит', 'Числа', 'Повторення Закону', 'Ісус Навин', 'Судді', 'Рут', '1 Самуїлова', '2 Самуїлова', '1 Царів', '2 Царів', '1 Хронік', '2 Хронік', 'Ездра', 'Неемія', 'Естер', 'Йов', 'Псалми', 'Приповісті', 'Екклезіяст', 'Пісня над піснями', 'Ісая', 'Єремія', 'Плач Єремії', 'Єзекіїль', 'Даниїл', 'Осія', 'Йоіл', 'Амос', 'Овдій', 'Йона', 'Михей', 'Наум', 'Авакум', 'Софонія', 'Огій', 'Захарія', 'Малахія', 'Від Матвія', 'Від Марка', 'Від Луки', 'Від Івана', 'Дії', 'До римлян', '1 до коринтян', '2 до коринтян', 'До галатів', 'До ефесян', "До филип'ян", 'До колоссян', '1 до солунян', '2 до солунян', '1 до Тимофія', '2 до Тимофія', 'До Тита', 'До Филимона', 'До євреїв', 'Якова', '1 Петра', '2 Петра', '1 Івана', '2 Івана', '3 Івана', 'Юди', "Об'явлення"];
  const USFM = 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ');
  const OSIS = 'Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev'.split(' ');
  const code = new Map();
  USFM.forEach((c, i) => code.set(c.toUpperCase(), i));
  OSIS.forEach((c, i) => code.set(c.toUpperCase(), i));
  // інші поширені варіанти кодів
  [['PSALMS', 18], ['PSALM', 18], ['SOS', 21], ['CANT', 21], ['EZE', 25], ['JOEL', 28], ['NAH', 33], ['MARK', 40], ['JOHN', 42], ['ACTS', 43], ['PHIL', 49], ['JAMES', 58], ['JUDE', 64], ['REV', 65], ['APOC', 65]].forEach(([c, i]) => code.set(c, i));
  const bookIndex = c => { const i = code.get(String(c || '').trim().toUpperCase()); return i === undefined ? -1 : i; };

  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e.toLowerCase()] ?? m));
  const clean = s => decode(String(s)
    .replace(/<(note|NOTE|f|x|fig|rf|RF)\b[^>]*>[\s\S]*?<\/\1>/g, ' ')
    .replace(/<(note|NOTE|f|x|rf|RF)\b[^>]*\/>/g, ' ')
    .replace(/<[^>]+>/g, ''))
    .replace(/[\u00a0\s]+/g, ' ').replace(/\s+([,.;:!?»])/g, '$1').trim();
  const attr = (tag, name) => { const m = tag.match(new RegExp('\\b' + name + '\\s*=\\s*["\']([^"\']*)["\']', 'i')); return m ? m[1] : ''; };

  function empty() { return UK.map(n => ({ name: n, chapters: [] })); }
  function put(books, b, c, v, text) {
    if (b < 0 || b > 65 || !(c >= 1) || !(v >= 1) || c > 200 || v > 200) return;
    const ch = books[b].chapters;
    while (ch.length < c) ch.push([]);
    const vs = ch[c - 1];
    while (vs.length < v) vs.push('');
    vs[v - 1] = vs[v - 1] ? vs[v - 1] + ' ' + text : text;
  }
  function finish(books, name, extra = {}) {
    for (const b of books) for (const ch of b.chapters) for (let i = 0; i < ch.length; i++) ch[i] = (ch[i] || '').trim();
    const total = books.reduce((n, b) => n + b.chapters.reduce((m, c) => m + c.filter(Boolean).length, 0), 0);
    if (total < 20) throw new Error('у файлі не знайшлося віршів Біблії');
    const out = { name: String(name || 'Мій переклад').trim().slice(0, 80), books };
    if (extra.license) out.license = String(extra.license).trim().slice(0, 300);
    if (lxxPsalms(out)) out.numbering = 'lxx';
    return out;
  }
  // Псалом 9 у нумерації Септуаґінти — це 9 і 10 разом (38–39 віршів), у масоретській — 20–21.
  function lxxPsalms(bible) {
    const ps = bible.books[18] && bible.books[18].chapters;
    return !!(ps && ps.length >= 150 && ps[8] && ps[8].length >= 30);
  }

  function fromJson(obj, fallbackName) {
    if (!obj || !Array.isArray(obj.books) || !obj.books.every(b => b && Array.isArray(b.chapters))) throw new Error('невірний формат файлу');
    if (obj.numbering !== 'lxx' && lxxPsalms(obj)) obj.numbering = 'lxx';
    if (!obj.name) obj.name = fallbackName;
    return obj;
  }
  // bolls.life: [{ translation, book: 1–66, chapter, verse, text, comment? }], у text — HTML із виносками
  const BOLLS = {
    CUV23: { name: 'Сучасний переклад (УБТ, 2023)', license: 'Біблія. Сучасний переклад © Українське Біблійне Товариство, 2020–2023' },
    UMT: { name: 'Свята Біблія: Сучасною мовою', merged: true }
  };
  function fromBolls(list, fallbackName) {
    const books = empty();
    for (const r of list) {
      if (!r || typeof r.text !== 'string') continue;
      // <sup> — позначки виносок, <S> — номери Стронга
      const text = clean(r.text.replace(/<(sup|S)\b[^>]*>[\s\S]*?<\/\1>/g, '').replace(/<br\s*\/?>/gi, ' ').replace(/`/g, ''));   // ` — розмітка перед іменами Бога в «Библии Гёце»
      if (text) put(books, r.book - 1, r.chapter, r.verse, text);
    }
    const known = BOLLS[list[0] && list[0].translation] || (list.some(r => r && r.gece_headings) ? { name: 'Синодальный перевод (Библия Гёце)' } : null);
    const out = finish(books, known ? known.name : fallbackName, { license: known && known.license });
    if (known && known.merged) out.merged = true;
    return out;
  }
  function fromZefania(x, fallbackName) {
    const books = empty();
    const title = (x.match(/<title>([\s\S]*?)<\/title>/i) || [])[1];
    const rights = (x.match(/<rights>([\s\S]*?)<\/rights>/i) || [])[1];
    const bre = /<BIBLEBOOK\b([^>]*)>([\s\S]*?)<\/BIBLEBOOK>/gi;
    let bm;
    while ((bm = bre.exec(x))) {
      const n = +attr(bm[1], 'bnumber'); if (!(n >= 1 && n <= 66)) continue;
      const b = n - 1, bname = attr(bm[1], 'bname');
      if (bname) books[b].name = decode(bname).trim();
      const cre = /<CHAPTER\b([^>]*)>([\s\S]*?)<\/CHAPTER>/gi; let cm;
      while ((cm = cre.exec(bm[2]))) {
        const c = +attr(cm[1], 'cnumber');
        const vre = /<VERS\b([^>]*)>([\s\S]*?)<\/VERS>/gi; let vm;
        while ((vm = vre.exec(cm[2]))) put(books, b, c, +attr(vm[1], 'vnumber'), clean(vm[2]));
      }
    }
    return finish(books, title ? clean(title) : fallbackName, { license: rights && clean(rights) });
  }
  // USFX і OSIS: позначки віршів «мілстоунами», текст між ними
  function fromMilestones(x, fallbackName, kind) {
    const books = empty();
    let b = -1, c = 0, v = 0, buf = '';
    const flush = () => { if (b >= 0 && c && v) { const t = clean(buf); if (t) put(books, b, c, v, t); } buf = ''; };
    // прибрати примітки цілком, щоб їхній текст не потрапив у вірші
    x = x.replace(/<(note|f|x)\b[^>]*>[\s\S]*?<\/\1>/g, ' ').replace(/<(note|f|x)\b[^>]*\/>/g, ' ');
    const re = kind === 'usfx'
      ? /<book\b[^>]*\bid\s*=\s*["']([^"']+)["'][^>]*>|<c\b[^>]*\bid\s*=\s*["'](\d+)["'][^>]*\/?>|<v\b[^>]*\bid\s*=\s*["'](\d+)[^"']*["'][^>]*\/?>|<ve\s*\/>|<\/book>/gi
      : /<div\b[^>]*\btype\s*=\s*["']book["'][^>]*\bosisID\s*=\s*["']([^"']+)["'][^>]*>|<chapter\b[^>]*\bosisID\s*=\s*["'][^"'.]+\.(\d+)["'][^>]*\/?>|<verse\b[^>]*\b(?:osisID|sID)\s*=\s*["'][^"'.]+\.\d+\.(\d+)[^"']*["'][^>]*\/?>|<verse\b[^>]*\beID\s*=[^>]*\/>|<\/verse>/gi;
    let last = 0, m;
    while ((m = re.exec(x))) {
      buf += x.slice(last, m.index); last = re.lastIndex;
      if (m[1] !== undefined) { flush(); b = bookIndex(m[1]); c = 0; v = 0; }
      else if (m[2] !== undefined) { flush(); c = +m[2]; v = 0; }
      else if (m[3] !== undefined) { flush(); v = +m[3]; }
      else { flush(); v = 0; }
    }
    flush();
    const title = (x.match(kind === 'usfx' ? /<h\b[^>]*>([\s\S]*?)<\/h>/i : /<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1];
    const rights = kind === 'osis' ? (x.match(/<rights\b[^>]*>([\s\S]*?)<\/rights>/i) || [])[1] : '';
    return finish(books, kind === 'osis' && title ? clean(title) : fallbackName, { license: rights && clean(rights) });
  }
  // «GEN 1:1 Текст», «Gen 1:1 Текст», «Ps 23:1 …»
  function fromLines(t, fallbackName) {
    const books = empty();
    for (const line of t.split(/\r?\n/)) {
      const m = line.match(/^\s*([1-3]?\s?[A-Za-z]{2,6})\.?\s+(\d+):(\d+)\s+(.*)$/);
      if (!m) continue;
      put(books, bookIndex(m[1].replace(/\s/g, '')), +m[2], +m[3], clean(m[4]));
    }
    return finish(books, fallbackName);
  }

  function parse(fileName, text) {
    const base = String(fileName || '').replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Мій переклад';
    let t = String(text || '').replace(/^\uFEFF/, '');
    const head = t.slice(0, 4000);
    if (/^\s*[{[]/.test(t)) { const j = JSON.parse(t); return Array.isArray(j) ? fromBolls(j, base) : fromJson(j, base); }
    if (/<XMLBIBLE\b/i.test(head) || /<BIBLEBOOK\b/i.test(t.slice(0, 200000))) return fromZefania(t, base);
    if (/<usfx\b/i.test(head)) return fromMilestones(t, base, 'usfx');
    if (/<osis\b/i.test(head)) return fromMilestones(t, base, 'osis');
    return fromLines(t, base);
  }

  const api = { parse, lxxPsalms, bookIndex, UK_NAMES: UK };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.BibleImport = api;
})();
