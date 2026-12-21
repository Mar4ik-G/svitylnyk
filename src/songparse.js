// Розбір тексту пісні на розділи та слайди + очищення від акордів
(function () {
  const SECTION_WORDS = [
    'куплет', 'припев', 'приспів', 'приспив', 'пред[\\s-]?припев', 'передприспів', 'перед[\\s-]?приспів', 'пре[\\s-]?припев', 'пре[\\s-]?приспів',
    'бридж', 'брідж', 'мост', 'міст', 'проигрыш', 'програш', 'интро', 'інтро', 'вступ', 'вступление', 'кода', 'окончание', 'закінчення', 'кінцівка', 'концовка',
    'запев', 'тег', 'тэг', 'речитатив', 'аутро',
    'verse', 'chorus', 'pre[\\s-]?chorus', 'bridge', 'intro', 'outro', 'tag', 'ending', 'interlude', 'instrumental', 'refrain', 'coda'
  ];
  const SECTION_RE = new RegExp('^\\s*[\\[(]?\\s*(\\d+\\s*[-.]?\\s*)?(' + SECTION_WORDS.join('|') + ')(\\s*\\d+)?\\s*[\\])]?\\s*(x\\s*\\d+|х\\s*\\d+|\\d+\\s*р(аз)?\\.?)?\\s*[:.]?\\s*$', 'i');
  // Окремий розділ з текстом у тому ж рядку: «Припев: В Тебе я нуждаюсь»
  const SECTION_INLINE_RE = new RegExp('^\\s*(\\d+\\s*)?(' + SECTION_WORDS.join('|') + ')(\\s*\\d+)?\\s*:\\s*(.+)$', 'i');

  const CHORD = /^[\(\[]?[A-H](#|b|♯|♭)?(m|maj|min|dim|aug|sus|add|M)?\d{0,2}(sus\d|add\d|maj\d|b\d|#\d|\+|-|°|ø)*(\/[A-H](#|b)?)?[\)\]]?$/;
  function isChordToken(t) {
    return CHORD.test(t) || /^(\||\/|-|–|x\d+|х\d+|\(x?\d+\)|N\.C\.|\.{2,}|%)$/i.test(t);
  }
  function isChordLine(line) {
    const tokens = line.trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) return false;
    const chords = tokens.filter(isChordToken).length;
    return chords === tokens.length || (tokens.length >= 3 && chords / tokens.length >= 0.75);
  }

  function stripChords(text) {
    return text
      .replace(/\r/g, '')
      .split('\n')
      .filter(l => !isChordLine(l))
      .map(l => l.replace(/\[[A-H][^\]\s]{0,8}\]/g, '')    // вбудовані [Am]
                 .replace(/\s+$/g, ''))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function normalizeLabel(raw) {
    let s = raw.trim().replace(/[:.\[\]()]+$/g, '').replace(/^[\[(]/, '').trim();
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  // Повертає [{label, lines:[]}]
  // Рядки-повтори («x2», «(х3)», «2 рази») і рядки з самими акордами на екран не виводяться
  const REPEAT_RE = /^[\(\[]?\s*(?:[xх×*]\s*\d+|\d+\s*(?:[xх×]|р\.?|раз[аиів]?|times))\s*[\)\]]?\s*[.!]?$/i;
  const BRACKET_RE = /^\s*\[([^\[\]]{1,40})\]\s*:?\s*$/;
  function isJunkLine(l) { const t = l.trim(); return !!t && (REPEAT_RE.test(t) || isChordLine(t)); }

  // Розділи з номерами рядків: [{id, label, header: № рядка|null, lines:[{t, n}]}]
  function parseSections(text) {
    const lines = (text || '').replace(/\r/g, '').split('\n');
    const sections = [];
    let cur = null, id = 0;
    const push = () => { if (cur) sections.push(cur); };
    lines.forEach((raw, n) => {
      const line = raw.replace(/\s+$/, '');
      const br = line.match(BRACKET_RE);
      if (br && !isChordLine(br[1])) { push(); cur = { id: id++, label: normalizeLabel(br[1]), header: n, lines: [] }; return; }
      if (SECTION_RE.test(line)) { push(); cur = { id: id++, label: normalizeLabel(line), header: n, lines: [] }; return; }
      const m = line.match(SECTION_INLINE_RE);
      if (m && m[4].trim().length > 1) { push(); cur = { id: id++, label: normalizeLabel(line.split(':')[0]), header: n, lines: [{ t: m[4].trim(), n }] }; return; }
      if (!cur) cur = { id: id++, label: '', header: null, lines: [] };
      cur.lines.push({ t: line, n });
    });
    push();
    return sections.filter(s => s.lines.some(l => l.t.trim() && !isJunkLine(l.t)));
  }

  function chunk(lines, maxLines) {
    if (!maxLines || lines.length <= maxLines) return [lines];
    const n = Math.ceil(lines.length / maxLines);
    const size = Math.ceil(lines.length / n);
    const out = [];
    for (let i = 0; i < lines.length; i += size) out.push(lines.slice(i, i + size));
    return out;
  }

  // Слайди: [{label, section, text, lines:[№ рядків], header, sectionId}]
  function toSlides(text, maxLines = 0) {
    const slides = [];
    for (const s of parseSections(text)) {
      // порожній рядок усередині розділу ділить його на слайди
      const groups = [[]];
      for (const l of s.lines) {
        if (!l.t.trim()) { if (groups[groups.length - 1].length) groups.push([]); }
        else if (!isJunkLine(l.t)) groups[groups.length - 1].push(l);
      }
      const parts = [];
      for (const g of groups.filter(g => g.length)) parts.push(...chunk(g, +maxLines));
      parts.forEach((p, i) => slides.push({
        label: s.label ? (parts.length > 1 ? `${s.label} (${i + 1}/${parts.length})` : s.label) : '',
        section: s.label,
        text: p.map(l => l.t.trim()).join('\n'),
        lines: p.map(l => l.n),
        header: s.header,
        sectionId: s.id
      }));
    }
    return slides;
  }

  // Видалити з тексту рядки одного слайду (і заголовок розділу, якщо від розділу нічого не лишилось)
  function removeSlide(text, index, maxLines = 0) {
    const slides = toSlides(text, maxLines);
    const sl = slides[index];
    if (!sl) return text;
    const drop = new Set(sl.lines);
    const siblings = slides.filter(x => x.sectionId === sl.sectionId);
    if (siblings.length === 1 && sl.header != null) {
      drop.add(sl.header);
      // разом із розділом прибрати і його «сміттєві» рядки (x2, акорди)
      const sec = parseSections(text).find(x => x.id === sl.sectionId);
      if (sec) sec.lines.forEach(l => { if (isJunkLine(l.t)) drop.add(l.n); });
    }
    const lines = (text || '').replace(/\r/g, '').split('\n').filter((_, n) => !drop.has(n));
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\s*\n/, '').trim();
  }

  // Очищення імпортованого з сайту тексту
  function cleanImported(text, title) {
    let t = stripChords(text || '');
    // прибрати рядок з назвою, якщо він дублюється на початку
    if (title) {
      const first = t.split('\n')[0].trim().toLowerCase();
      if (first && title.toLowerCase().includes(first)) t = t.split('\n').slice(1).join('\n').trim();
    }
    return t;
  }

  // Розділити «Назва — Автор» або «Назва Автор»
  function splitTitle(raw) {
    let t = (raw || '').replace(/\s*[|–—-]\s*(holychords|аккорды|акорди|текст).*$/i, '').replace(/\s*(аккорды|акорди|текст песни|текст пісні).*$/i, '').trim();
    const m = t.match(/^(.*?)\s+[–—-]\s+(.*)$/);
    if (m) return { title: m[1].trim(), author: m[2].trim() };
    return { title: t, author: '' };
  }

  window.SongParse = { toSlides, parseSections, removeSlide, stripChords, cleanImported, splitTitle, isChordLine, isJunkLine };
})();
