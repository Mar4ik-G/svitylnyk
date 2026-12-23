// Місця з Біблії в усному мовленні: «Євангелія від Івана, третій розділ, шістнадцятий вірш»,
// «двадцять третій псалом», «Римлян, 8 розділ … читаємо 28 вірш» (розділ пам'ятаємо між фразами).
// detect(text, ctx, now) → { refs: [{ book, chapter, v1, v2 }], ctx }. Номери розділів і віршів — з 1.
(function (root) {
  'use strict';
  const FOLD = { 'і': 'и', 'ї': 'и', 'ы': 'и', 'й': 'и', 'є': 'е', 'э': 'е', 'ё': 'е', 'ґ': 'г' };
  const fold = s => String(s || '').toLowerCase().replace(/[ьъ'’ʼ`´\u0301]/g, '').replace(/[іїыйєэёґ]/g, c => FOLD[c]);
  const rx = s => new RegExp('^(?:' + fold(s) + ')$');
  const CTX_MS = 5 * 60000;   // скільки пам'ятаємо названу книгу й розділ

  // [книга, вираз, прапорці]. num: { 1: книга, 2: книга } — потрібен номер перед назвою;
  // name — це й звичайне ім'я чи слово, тож саме число після нього ще нічого не означає.
  const BOOKS = [
    [0, 'буття|бытия|бытие|бутя'], [1, 'вихід|виходу|исход|исхода', 'name'], [2, 'левит|левита'],
    [3, 'числа|чисел|числ', 'name'], [4, 'повторення|повторення?закону|второзаконня|второзаконие|второзакония', 'name'],
    [5, 'навина?|навину'], [6, 'суддів|судді|судей|судьи', 'name'], [7, 'рут|руф|руфь|руфи'],
    ['sam', 'самуїла|самуїлов(?:а|ої|у)|самуила'], ['kgs', 'царів|царей|царств'], ['chr', 'хронік|хроніки|хроник|параліпоменон|паралипоменон'],
    [14, 'ездр(?:а|и|ы|у)'], [15, 'неемі(?:я|ї|ю)|нееми(?:я|и|ю)'], [16, 'естер|естери|есфир|есфири'], [17, 'йова?|иова?|єв', 'name'],
    [18, 'псалом|псалма|псалмі|псалму|псалми|псалмів|псалме|псалмы|псалмов|псалтир|псалтирь|псалтиря|псалтирі|псалтыри'],
    [19, 'приповіст(?:і|ей|ях)|приповідк(?:и|ах)|притч(?:і|и|ей|ах)|притчей', 'name'],
    [20, 'екклезіяст(?:а|ова)?|екклезіаст(?:а|ова)?|еклезіяст(?:а|ова)?|еклезіаст(?:а|ова)?|еклесіаст(?:а|ова)?|екклесиаста?|проповідника', ''],
    [21, 'пісн(?:я|і)?над?піснями'], [22, 'іса(?:я|ї|ю)|иса(?:ия|ии|ию)'], [23, '(?:є|и?е|я)ремі(?:я|ї|ю)|иереми(?:я|и|ю)'],
    [24, 'плач'], [25, '(?:є|и?е)зекі(?:ї|и)л(?:ь|я|ю)|иезекиил(?:ь|я|ю)'], [26, 'дани(?:ї|и)ла?|даніїла?|даніла|даниила?', 'name'],
    [27, 'осі(?:я|ї|ю)|оси(?:я|и|ю)'], [28, '(?:йо|ио)(?:і|ї|и)л(?:ь|я)?'], [29, 'амоса?'], [30, 'овді(?:й|я)|авді(?:й|я)|авди(?:й|я)'],
    [31, 'йон(?:а|и)|ион(?:а|ы)'], [32, 'михе(?:й|я)|міхе(?:й|я)'], [33, 'наума?'], [34, 'ав{1,2}акума?'], [35, 'софоні(?:я|ї)|софони(?:я|и)'],
    [36, 'огі(?:й|я)|аг{1,2}е(?:й|я)'], [37, 'захарі(?:я|ї|ю)|захари(?:я|и|ю)'], [38, 'малахі(?:я|ї|ю)|малахи(?:я|и|ю)'],
    [39, 'матві(?:я|ю)|матфе(?:я|ю)|маттея', 'name'], [40, 'марка', 'name'], [41, 'луки', 'name'], ['john', 'івана|іоана|іоанна|иоан{1,2}а', 'name'],
    [43, 'ді(?:ї|й|ях)|діян(?:ь|ня|нях)|деян(?:ия|ий|иях)', 'name'], [44, 'р[иі]млян(?:ам|ах)?'],
    ['cor', 'кори[нм](?:т|ф|ц)[а-я]*'], [47, 'галат(?:ів|ам|ах|ов)?'], [48, 'ефес(?:ян|ян?ам|янах|ів)|єфіс(?:ян|янам)|ефіс(?:ян|янам)|ефесіан(?:ам)?'],
    [49, 'фил{1,2}и?п[пиія]*(?:ян|янам|цам|йцам|ійцам)|філіп[пиія]*(?:ян|янам|йців|ців)'], [50, 'кол{1,2}ос{1,2}(?:ян|янам|янах)'],
    ['ths', 'солун(?:ян|янам|янах)|сол{1,2}онян|фес{1,2}алон[а-я]*'], ['tim', 'тимофі(?:я|ю)|тімофі(?:я|ю)|тимофе(?:я|ю)', 'name'],
    [55, 'тита|титу|тіта', 'name'], [56, 'фил{1,2}имона|філімона|филимону'], [57, 'євреїв|евреям|євреям'],
    [58, 'якова|иакова', 'name'], ['pet', 'петра', 'name'], [64, 'юди|іуди|иуды', 'name'],
    [65, "об'явлення|обявленн(?:я|і)|одкровенн(?:я|і)|откровен(?:ие|ия|ии)|апокаліпсис(?:а|у)?|апокалипсис(?:а)?", 'name']
  ].map(([b, r, f]) => ({ b, r: rx(r), name: f === 'name' }));
  const NUMBERED = { sam: [8, 9], kgs: [10, 11, 12], chr: [12, 13], cor: [45, 46], ths: [51, 52], tim: [53, 54], pet: [59, 60], john: [61, 62, 63] };
  const ONE_CH = new Set([30, 56, 62, 63, 64]);
  // слова, які можуть стояти між номером книги й назвою
  const LEAD = rx('послання|послание|послания|посланні|посланню|лист|листа|листі|книга|книги|книзі|книгу|до|к|апостола|павла|святого|соборне|соборного|пророка');
  const EPISTLE = rx('послання|послание|послания|посланні|посланню|лист|листа|листі');
  const FILL = rx('послання|послание|книга|книги|пророка|апостола|святих|святых|апостолів|апостолов|від|от|закону|соломона|єремії|иеремии|богослова');
  const CH = rx('розділ|розділу|розділі|розділом|розділи|глава|главу|главі|глави|главе|главы|раздел|раздела|разделе');
  const VS = rx('вірш|вірша|вірші|віршу|віршем|віршів|вірша?х|верш|вирш|стих|стиха|стихи|стихе|стихів|стихов|стиху|стихом');
  const FROM = rx('з|із|зі|від|с|со|от|починаючи|начиная');
  const TO = rx('по|до|-');
  const AND = rx('і|й|та|и');
  // після такого слова число — не розділ
  const COUNT = /^(?:годин|хвилин|секунд|рок|рик|лит|дн|раз|людеи|чоловик|брат|сестер|дит|тисяч|миль|метр|процент|гривен|учн|час|минут|лет|год|человек)/;

  const END = '(?:ий|ій|а|я|е|є|ого|ього|ої|ому|ьому|у|ю|ій|им|ім|ою|их|ый|ой|ая|ое|ую|ом|ья|ье|ьего|ьей|ьем|ью|ьим)';
  const N = [];
  const add = (v, cardinal, ordinal) => N.push([v, rx(cardinal + (ordinal ? `|(?:${ordinal})${END}` : ''))]);
  add(1, 'один|одна|одне|одного|одному|одной', 'перш|перв'); add(2, 'два|дві|двох|двом|две|двух', 'друг|втор');
  add(3, 'три|трьох|трьом|трех', 'трет'); add(4, 'чотири|чотирьох|чотирьом|четыре|четырех', 'четверт');
  add(5, "п'ять|п'яти|п'ятьох|пять|пяти", "п'ят|пят"); add(6, 'шість|шести|шістьох|шесть', 'шост|шест');
  add(7, 'сім|семи|сімох|семь', 'сьом|седьм'); add(8, 'вісім|восьми|вісьмох|восемь', 'восьм|вос');
  add(9, "дев'ять|дев'яти|девять|девяти", "дев'ят|девят"); add(10, 'десять|десяти', 'десят');
  [['один', 'один'], ['дван', 'двен'], ['трин', 'трин'], ['чотирн', 'четырн'], ["п'ятн", 'пятн'], ['шістн', 'шестн'], ['сімн', 'семн'], ['вісімн', 'восемн'], ["дев'ятн", 'девятн']]
    .forEach(([u, r], i) => add(11 + i, `(?:${u}|${r})н?адцят[ьи]?`, `(?:${u}|${r})н?адцят`));
  add(20, 'двадцять|двадцяти|двадцать|двадцати', 'двадцят|двадцат'); add(30, 'тридцять|тридцяти|тридцать|тридцати', 'тридцят|тридцат');
  add(40, 'сорок|сорока', 'сороков'); add(50, "п'ятдесят|п'ятдесяти|пятьдесят|пятидесяти", "п'ятдесят|пятидесят");
  add(60, 'шістдесят|шістдесяти|шестьдесят|шестидесяти', 'шістдесят|шестидесят'); add(70, 'сімдесят|сімдесяти|семьдесят|семидесяти', 'сімдесят|семидесят');
  add(80, 'вісімдесят|вісімдесяти|восемьдесят|восьмидесяти', 'вісімдесят|восьмидесят'); add(90, "дев'яносто|дев'яноста|девяносто", "дев'яност|девяност");
  add(100, 'сто|ста', 'сот');
  const wordNum = w => { for (const [v, r] of N) if (r.test(w)) return v; return 0; };

  // → [{ t: 'n', a, b } | { t: 'ch' } | { t: 'vs' } | { t: 'stop' } | { t: 'w', w }]
  function tokenize(text) {
    const src = String(text || '').replace(/[–—−]/g, '-').replace(/(\d)\s*-?\s*(?:й|ий|ти|ма|ох|ьох|го|ого|ої|му|ому|ій|я|а|е|та|тий|ша|ше|х)(?![\p{L}])/gu, '$1 ');
    const raw = (src.match(/\d+|[\p{L}'’ʼ`´\u0301]+|[.!?;-]/gu) || []);
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const s = raw[i];
      if (/^\d/.test(s)) { out.push({ t: 'n', a: +s, b: +s }); continue; }
      if (s === '-') { out.push({ t: 'w', w: '-' }); continue; }
      if (/^[.!?;]$/.test(s)) { if (!(s === '.' && /^\d/.test(raw[i - 1] || '') && /^\d/.test(raw[i + 1] || ''))) out.push({ t: 'stop' }); continue; }
      const w = fold(s); if (!w) continue;
      if (CH.test(w)) { out.push({ t: 'ch' }); continue; }
      if (VS.test(w)) { out.push({ t: 'vs' }); continue; }
      const v = wordNum(w);
      if (v) {
        // «сто» + «двадцять» + «третій» → 123
        const p = out[out.length - 1];
        if (p && p.word && ((p.last === 100 && v < 100) || (p.last >= 20 && p.last < 100 && v < 10))) { p.a = p.b = p.a + v; p.last = v; }
        else out.push({ t: 'n', a: v, b: v, word: true, last: v, w });
        continue;
      }
      out.push({ t: 'w', w });
    }
    // діапазони: «4 по 7», «8-9», «16 і 17»
    const T = [];
    for (let i = 0; i < out.length; i++) {
      const p = T[T.length - 1], q = out[i + 1], x = out[i];
      if (x.t === 'w' && p && p.t === 'n' && p.a === p.b && q && q.t === 'n' && q.a > p.a && (TO.test(x.w) || (AND.test(x.w) && q.a === p.a + 1))) { p.b = q.a; p.dash = x.w === '-'; i++; continue; }
      T.push(x);
    }
    return T.filter(x => !(x.t === 'w' && x.w === '-'));
  }

  function findBooks(T) {
    const out = [];
    for (let i = 0; i < T.length; i++) {
      if (T[i].t !== 'w') continue;
      let w = T[i].w, len = 1;
      if (/^писн/.test(w)) { const n = T.slice(i + 1, i + 3).map(x => x.w || '').join(''); if (n === 'надписнями' || n.startsWith('писнеи')) { out.push({ i, len: n.startsWith('писнеи') ? 2 : 3, b: 21 }); i += 2; } continue; }
      const d = BOOKS.find(x => x.r.test(w)); if (!d) continue;
      if (d.b === 23 && out.length && out[out.length - 1].b === 24 && out[out.length - 1].i === i - 1) { out[out.length - 1].len = 2; continue; }   // «Плач Єремії»
      let b = d.b, start = i, lead = 0, epistle = false;
      for (let k = i - 1; k >= 0 && k >= i - 5; k--) {
        const x = T[k];
        if (x.t === 'n') { if (x.a === x.b && x.a <= 4 && !(T[k - 1] && T[k - 1].t !== 'w' && T[k - 1].t !== 'stop' && T[k - 1].t !== 'n')) { lead = x.a; start = k; } break; }
        if (x.t !== 'w' || !LEAD.test(x.w)) break;
        if (EPISTLE.test(x.w)) epistle = true;
      }
      // «до Коринтян перше послання»
      if (!lead && typeof b === 'string') { const n = T[i + 1], e = T[i + 2]; if (n && n.t === 'n' && n.a <= 3 && e && e.t === 'w' && EPISTLE.test(e.w)) { lead = n.a; len = 3; } }
      if (typeof b === 'string') {
        const list = NUMBERED[b];
        if (b === 'john' && !lead && !epistle) b = 42;
        else if (b === 'kgs') b = /^царств$/.test(w) ? [8, 9, 10, 11][(lead || 1) - 1] : [10, 11][(lead || 1) - 1];
        else { b = list[(lead || 1) - 1]; }
        if (b == null) continue;
      } else start = i;
      while (T[i + len] && T[i + len].t === 'w' && FILL.test(T[i + len].w)) len++;
      out.push({ i, len, start, b, name: d.name && !(lead && typeof d.b === 'string') && !epistle, w });
      i += len - 1;
    }
    return out;
  }

  function detect(text, ctx, now = Date.now()) {
    const T = tokenize(text), books = findBooks(T);
    ctx = ctx && now - ctx.at < CTX_MS ? { ...ctx } : null;
    const inBook = new Set(); books.forEach(b => { for (let k = b.start; k < b.i + b.len; k++) inBook.add(k); });
    const isN = k => T[k] && T[k].t === 'n' && !inBook.has(k) && !T[k].used;
    // яке число належить кожному «розділ» / «вірш»
    const ev = [];
    const after = k => { let j = k + 1; if (T[j] && T[j].t === 'w' && FROM.test(T[j].w)) j++; return isN(j) ? j : -1; };
    const marks = T.map((x, k) => k).filter(k => T[k].t === 'ch' || T[k].t === 'vs');
    let style = null;
    for (const k of marks) {
      const post = after(k);
      // «Псалом 119, вірш 105»: число одразу після назви — це розділ, а вірш — далі
      const pre = isN(k - 1) && !(T[k].t === 'vs' && post >= 0 && books.some(b => b.i + b.len === k - 1)) ? k - 1 : -1;
      if (style == null) style = pre >= 0 ? 'pre' : post >= 0 ? 'post' : null;
      const j = style === 'post' ? (post >= 0 ? post : pre) : (pre >= 0 ? pre : post);
      if (j < 0) continue;
      T[j].used = true; ev.push({ t: T[k].t, a: T[j].a, b: T[j].b, i: Math.min(j, k), e: Math.max(j, k) });
    }
    // числа одразу після назви: «Івана 3 16», «Псалом 23», і номер перед словом «псалом»
    for (const bk of books) {
      const s = bk.i + bk.len;
      if (bk.b === 18 && isN(bk.i - 1) && !/^псалм(?:и|ив|ов)$/.test(bk.w)) { const x = T[bk.i - 1]; x.used = true; ev.push({ t: 'ch', a: x.a, i: bk.i - 1, e: bk.i - 1, own: bk }); }
      if (!isN(s)) continue;
      const x = T[s], y = isN(s + 1) ? T[s + 1] : null, nx = T[s + (y ? 2 : 1)];
      if (nx && nx.t === 'w' && COUNT.test(nx.w)) continue;
      if (y) { x.used = y.used = true; ev.push({ t: 'ch', a: x.a, i: s, e: s }, { t: 'vs', a: y.a, b: y.b, i: s + 1, e: s + 1 }); continue; }
      const next = ev.find(e => e.i > s && e.i <= s + 2);
      if (x.b > x.a) { if (!x.dash) continue; x.used = true; ev.push({ t: 'ch', a: x.a, i: s, e: s }, { t: 'vs', a: x.b, b: x.b, i: s, e: s }); continue; }   // «Івана 3-16»
      if (bk.name && nx && nx.t !== 'stop' && !(next && next.t === 'vs')) continue;
      x.used = true;
      if (ONE_CH.has(bk.b)) ev.push({ t: 'ch', a: 1, i: s, e: s }, { t: 'vs', a: x.a, b: x.b, i: s, e: s });
      else ev.push({ t: 'ch', a: x.a, i: s, e: s });
    }
    // «Івана, 3 розділ, 16»
    for (const e of ev.slice()) if (e.t === 'ch' && isN(e.e + 1) && !ev.some(o => o.i === e.e + 1)) {
      const y = T[e.e + 1], nx = T[e.e + 2]; if (nx && nx.t === 'w' && COUNT.test(nx.w)) continue;
      y.used = true; ev.push({ t: 'vs', a: y.a, b: y.b, i: e.e + 1, e: e.e + 1 });
    }
    ev.sort((a, b) => a.i - b.i || (a.t === 'ch' ? -1 : 1));

    // чий це розділ: після назви — цієї книги; якщо після назви розділу немає — той, що перед нею («у 3 розділі Івана»)
    books.forEach((bk, n) => {
      const s = bk.i + bk.len, lim = Math.min(books[n + 1] ? books[n + 1].start : Infinity, s + 14);
      if (ev.some(e => e.own === bk) || ev.some(e => e.t === 'ch' && e.i >= s && e.i < lim)) return;
      const from = Math.max(n ? books[n - 1].i + books[n - 1].len : 0, bk.start - 5);
      const back = ev.filter(e => e.t === 'ch' && !e.own && e.i >= from && e.e < bk.start).pop();
      const prevHas = back && n && ev.some(e => e === back && e.i - (books[n - 1].i + books[n - 1].len) <= 2);
      if (!back || prevHas) return;
      back.own = bk;
      const v = ev.filter(e => e.t === 'vs' && !e.own && Math.abs(e.i - back.i) <= 4 && e.e < bk.start).pop(); if (v) v.own = bk;
    });

    const refs = [];
    const push = (book, chapter, v) => { if (!(chapter > 0 && chapter <= 150)) return; const r = { book, chapter, v1: v ? v.a : null, v2: v ? v.b : null }; if (!refs.some(x => x.book === r.book && x.chapter === r.chapter && x.v1 === r.v1 && x.v2 === r.v2)) refs.push(r); };
    const run = list => {
      let open = false, pend = null;
      list.forEach((e, n) => {
        if (e.t === 'ch') {
          if (open) push(ctx.book, ctx.chapter, null);
          ctx.chapter = e.a; open = true;
          if (pend) { push(ctx.book, ctx.chapter, pend); pend = null; open = false; }
        } else {
          const nx = list[n + 1];
          if (nx && nx.t === 'ch' && nx.i - e.e <= 2 && !open) { pend = e; return; }   // «16 вірш 3 розділу»
          if (ctx.chapter) { push(ctx.book, ctx.chapter, e); open = false; }
        }
      });
      if (open) push(ctx.book, ctx.chapter, null);
    };
    const free = (a, b) => ev.filter(e => !e.own && e.i >= a && e.i < b);
    if (ctx && ctx.book != null) { const l = free(0, books.length ? books[0].start : Infinity); if (l.length) { run(l); ctx.at = now; } }
    books.forEach((bk, n) => {
      const s = bk.i + bk.len, end = books[n + 1] ? books[n + 1].start : Infinity;
      const own = ev.filter(e => e.own === bk), l = own.concat(free(s, end));
      // просто ім'я («Івана ми бачили») не скидає те, що вже назвали
      if (!l.length && bk.name) { if (!ctx) ctx = { book: bk.b, chapter: null, at: now }; return; }
      if (bk.name && !l.some(e => e.t === 'ch') && ctx && ctx.chapter) { run(l); return; }
      ctx = { book: bk.b, chapter: null, at: now };
      run(l);
    });
    return { refs, ctx };
  }

  const api = { detect, tokenize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpeechRef = api;
})(typeof window !== 'undefined' ? window : globalThis);
