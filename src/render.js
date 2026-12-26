// Спільний рендер для вікна ефіру і мініатюр на пульті.
// Розміри шрифтів у стилі задаються «у пікселях для екрана висотою 1080».
(function () {
  const DEFAULT_STYLE = {
    fontFamily: 'Montserrat',
    fontUrl: '',         // власний шрифт (svmedia://…)
    fontWeight: 700,
    italic: false,
    letterSpacing: 0,    // сотих частки em
    textWidth: 100,      // % ширини
    outlineWidth: 0,
    outlineColor: '#000000',
    shadowStrength: 70,  // 0–100
    fontSize: 90,
    bibleFontSize: 70,
    autoFit: true,
    bold: true,
    uppercase: false,
    lineHeight: 1.25,
    textColor: '#ffffff',
    bgColor: '#000000',
    bgImage: '',
    bgDim: 0.35,
    bgDimColor: '#000000', // колір накладання поверх фото
    bgBlur: 0,           // розмиття фото, px для екрана висотою 1080
    bgSaturate: 100,     // насиченість фото, %
    bgVignette: 0,       // затемнення країв, %
    textBox: 0,          // підкладка під текст, % непрозорості
    textBoxColor: '#000000',
    align: 'center',
    valign: 'middle',
    shadow: true,
    outline: false,
    padding: 6,          // відсоток від ширини
    refSize: 42,
    refColor: '#ffd36b',
    refPosition: 'bottom',
    showTitle: false,
    transition: true
  };

  const fam = st => `"${st.fontFamily}", "Montserrat", Arial, sans-serif`;
  const fw = st => String(st.fontWeight || (st.bold ? 700 : 400));
  function shadowCss(st, k, scale = 1) {
    const s = Math.max(0, Math.min(100, +st.shadowStrength || 0)) / 100;
    if (!s) return '';
    return `0 ${3 * k * scale}px ${(6 + 10 * s) * k * scale}px rgba(0,0,0,${Math.min(1, 0.35 + 0.75 * s).toFixed(2)})` + (s > 0.75 ? `, 0 0 ${18 * k * scale}px rgba(0,0,0,${(s - 0.5).toFixed(2)})` : '');
  }
  function applyFont(el, st, k) {
    el.style.fontFamily = fam(st);
    el.style.fontWeight = fw(st);
    el.style.fontStyle = st.italic ? 'italic' : 'normal';
    el.style.letterSpacing = (+st.letterSpacing || 0) / 100 + 'em';
    const ow = +st.outlineWidth || 0;
    el.style.webkitTextStroke = ow ? `${ow * 2 * k}px ${st.outlineColor || '#000'}` : '';
    el.style.paintOrder = 'stroke fill';
  }
  // Шрифт ще не завантажено — малюємо після завантаження, щоб «автозменшення» рахувало правильно
  const fontPending = {}, customFonts = {};
  function ensureFont(st, redraw) {
    if (!document.fonts || !st.fontFamily) return;
    const key = st.fontFamily + '|' + (st.fontUrl || '');
    if (st.fontUrl && !customFonts[key]) {
      customFonts[key] = 1;
      try {
        const ff = new FontFace(st.fontFamily, `url("${st.fontUrl}")`, { weight: '1 1000', style: 'normal' });
        document.fonts.add(ff);
        ff.load().then(redraw, e => console.warn('font', e));
      } catch (e) { console.warn('font', e); }
      return;
    }
    const spec = `${st.italic ? 'italic ' : ''}${fw(st)} 40px "${st.fontFamily}"`;
    let ok = true;
    try { ok = document.fonts.check(spec, 'Аїґ'); } catch {}
    if (!ok && !fontPending[spec]) {
      fontPending[spec] = 1;
      document.fonts.load(spec, 'АБВїґєabc').then(() => { delete fontPending[spec]; redraw(); }, () => { delete fontPending[spec]; });
    }
  }

  function rgba(hex, a) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    const n = m ? parseInt(m[1], 16) : 0;
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  }
  const clamp = (v, lo, hi, d) => { v = +v; return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };

  function ensureStage(container, W, H) {
    let stage = container.querySelector(':scope > .sv-stage');
    if (!stage) {
      stage = document.createElement('div');
      stage.className = 'sv-stage';
      stage.innerHTML = '<div class="sv-bg"></div><div class="sv-dim"></div><div class="sv-vig"></div><canvas class="sv-flat"></canvas><div class="sv-layer sv-a"></div><div class="sv-layer sv-b"></div><div class="sv-black"></div>';
      container.appendChild(stage);
      stage._front = 'a';
    }
    stage.style.width = W + 'px';
    stage.style.height = H + 'px';
    return stage;
  }

  const PLAY_SVG = '<svg viewBox="0 0 24 24" width="100%" height="100%"><circle cx="12" cy="12" r="11" fill="rgba(0,0,0,.55)"/><path d="M10 8l6 4-6 4z" fill="#fff"/></svg>';
  function pad2(n) { return String(n).padStart(2, '0'); }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60;
    return h ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`;
  }
  // Що саме намалювати зараз (відлік тікає, слайд-шоу перемикається за часом)
  function frameOf(slide, now = Date.now()) {
    if (!slide) return null;
    if (slide.countdown) {
      const left = Math.ceil((slide.countdown.target - now) / 1000);
      const c = slide.countdown;
      if (left <= 0) return { kind: 'countdown-end', text: c.endText || '', countdownDone: true };
      // в останні секунди — лише таймер
      const quiet = c.quiet > 0 && left <= c.quiet;
      const msgs = (c.messages || []).filter(x => x && x.trim());
      const msg = !quiet && msgs.length ? msgs[Math.floor((now - (c.started || now)) / ((c.msgEvery || 8) * 1000)) % msgs.length] : '';
      return { kind: 'countdown', countdownTitle: quiet ? '' : (c.title || ''), countdownTime: fmtTime(left), countdownMsg: msg, quiet };
    }
    if (slide.loop) {
      const items = slide.loop.items || [];
      if (!items.length) return null;
      const idx = loopIndex(slide.loop, now);
      const it = items[idx];
      return it.kind === 'text' ? { kind: 'text', text: it.text, loopIndex: idx } : { media: { kind: 'image', url: it.url, fit: slide.loop.fit }, loopIndex: idx };
    }
    return slide;
  }
  function loopIndex(loop, now = Date.now()) {
    const n = (loop.items || []).length;
    if (!n) return 0;
    const step = Math.floor((now - loop.startedAt) / (loop.interval * 1000));
    return ((step % n) + n) % n;
  }

  // Розмістити фото/відео: поворот (0/90/180/270), масштаб (1 = вміщено повністю), зсув (частка ширини/висоти екрана)
  function coverZoom(m, W, H) {
    const rot = (((m.rot || 0) % 360) + 360) % 360;
    if (!m.w || !m.h) return 1;
    const sw = rot % 180 ? m.h : m.w, sh = rot % 180 ? m.w : m.h;
    return Math.max(W / sw, H / sh) / Math.min(W / sw, H / sh);
  }
  function placeMedia(el, m, W, H) {
    const rot = (((m.rot || 0) % 360) + 360) % 360;
    const st = el.style;
    if (!m.w || !m.h) {
      st.position = 'absolute'; st.left = '0'; st.top = '0'; st.width = '100%'; st.height = '100%';
      st.objectFit = m.fit === 'cover' ? 'cover' : 'contain';
      st.transform = rot ? `rotate(${rot}deg)` : '';
      return;
    }
    const sw = rot % 180 ? m.h : m.w, sh = rot % 180 ? m.w : m.h;
    const s0 = Math.min(W / sw, H / sh);
    const zoom = m.zoom || (m.fit === 'cover' ? coverZoom(m, W, H) : 1);
    const k = s0 * zoom;
    st.position = 'absolute'; st.left = '50%'; st.top = '50%'; st.right = 'auto'; st.bottom = 'auto';
    st.width = m.w * k + 'px'; st.height = m.h * k + 'px'; st.maxWidth = 'none'; st.maxHeight = 'none'; st.objectFit = 'fill';
    st.transform = `translate(-50%, -50%) translate(${(m.px || 0) * W}px, ${(m.py || 0) * H}px) rotate(${rot}deg)`;
  }

  function fillMedia(layer, m, player, W, H) {
    layer.classList.add('sv-mediaframe');
    layer.style.padding = '0';
    if (m.kind === 'image') {
      const img = document.createElement('img');
      img.className = 'sv-img'; img.src = m.url; img.draggable = false;
      placeMedia(img, m, W, H);
      layer.appendChild(img);
    } else if (m.kind === 'video' && !player) {
      if (m.thumb) { const img = document.createElement('img'); img.className = 'sv-img'; img.src = m.thumb; img.draggable = false; placeMedia(img, m, W, H); layer.appendChild(img); }
      const p = document.createElement('div'); p.className = 'sv-play'; p.innerHTML = PLAY_SVG; layer.appendChild(p);
    }
  }

  function fillCountdown(layer, f, st, H) {
    const k = H / 1080;
    const mk = (cls, txt, size) => {
      const d = document.createElement('div'); d.className = cls; d.textContent = txt;
      applyFont(d, st, k); d.style.color = st.textColor; d.style.fontSize = size * k + 'px';
      d.style.textShadow = shadowCss(st, k);
      return d;
    };
    if (f.countdownTitle) layer.appendChild(mk('sv-cd-title', f.countdownTitle, st.fontSize * 0.6));
    layer.appendChild(mk('sv-cd-time', f.countdownTime, st.fontSize * 2.2));
    if (f.countdownMsg) { const d = mk('sv-cd-msg', f.countdownMsg, st.fontSize * 0.7); d.style.whiteSpace = 'pre-line'; layer.appendChild(d); }
  }

  function fill(layer, slide, st, H, W, player) {
    layer.classList.remove('sv-mediaframe');
    if (slide && slide.media) { layer.innerHTML = ''; fillMedia(layer, slide.media, player, W, H); return; }
    const k = H / 1080;
    const isBible = slide && slide.kind === 'bible';
    const pad = (st.padding / 100) * W;
    layer.style.padding = `${pad * 0.6}px ${pad}px`;
    layer.style.justifyContent = { top: 'flex-start', middle: 'center', bottom: 'flex-end' }[st.valign] || 'center';
    layer.style.textAlign = st.align;
    layer.style.alignItems = { left: 'flex-start', center: 'center', right: 'flex-end' }[st.align] || 'center';
    layer.innerHTML = '';
    if (slide && slide.kind === 'countdown') { fillCountdown(layer, slide, st, H); return; }
    if (!slide || !slide.text) return;
    const ref = document.createElement('div');
    ref.className = 'sv-ref';
    const text = document.createElement('div');
    text.className = 'sv-text';
    text.textContent = st.uppercase ? slide.text.toUpperCase() : slide.text;
    applyFont(text, st, k);
    text.style.lineHeight = st.lineHeight;
    text.style.color = st.textColor;
    text.style.textShadow = shadowCss(st, k);
    const tw = Math.max(30, Math.min(100, +st.textWidth || 100));
    text.style.maxWidth = tw + '%';
    const box = clamp(st.textBox, 0, 100, 0) / 100;
    if (box) {
      text.classList.add('sv-boxed');
      text.style.backgroundColor = rgba(st.textBoxColor, box.toFixed(2));
    }
    const refText = slide.ref || (st.showTitle && slide.title ? slide.title : '');
    if (refText) {
      ref.textContent = refText;
      ref.style.fontSize = st.refSize * k + 'px';
      ref.style.color = st.refColor;
      ref.style.fontFamily = fam(st);
      ref.style.fontStyle = st.italic ? 'italic' : 'normal';
      ref.style.textShadow = shadowCss(st, k, 0.7);
    }
    if (refText && st.refPosition === 'top') { layer.appendChild(ref); layer.appendChild(text); }
    else { layer.appendChild(text); if (refText) layer.appendChild(ref); }

    let size = (isBible ? st.bibleFontSize : st.fontSize) * k;
    text.style.fontSize = size + 'px';
    if (st.autoFit) {
      const maxH = H - pad * 1.2 - (refText ? ref.offsetHeight + 20 * k : 0);
      const maxW = (W - pad * 2) * tw / 100;
      let lo = 10 * k, hi = size, guard = 0;
      if (text.scrollHeight > maxH || text.scrollWidth > maxW + 1) {
        while (hi - lo > 1 && guard++ < 30) {
          const mid = (lo + hi) / 2;
          text.style.fontSize = mid + 'px';
          if (text.scrollHeight > maxH || text.scrollWidth > maxW + 1) hi = mid; else lo = mid;
        }
        text.style.fontSize = lo + 'px';
      }
    }
  }

  // ---- Готовий фон ----
  // Фото з розмиттям і затемненням малюємо один раз у картинку розміром з екран. Далі телевізор лише накладає на неї слова:
  // без цього слабкий комп'ютер зменшував би велике фото на кожному слайді, і слова з'являлися б із затримкою.
  const BG_KEYS = ['bgImage', 'bgColor', 'bgDim', 'bgDimColor', 'bgBlur', 'bgSaturate', 'bgVignette'];
  const moves = u => /\.(gif|webp)$/i.test(u.slice(-6)) || /^data:image\/(gif|webp)/i.test(u.slice(0, 20));   // може бути анімацією — лишаємо браузеру
  function flatBackground(stage, st, W, H, px, wait = 250) {
    const cv = stage.querySelector('.sv-flat'), look = JSON.stringify(BG_KEYS.map(k => st[k])) + W + 'x' + H, key = look + '@' + Math.round(W * px);
    if (stage._flatKey === key) return;
    if (stage._flatLook !== look) stage.classList.remove('sv-flatted');   // поки готуємо нову картинку, фон показує CSS — на вигляд те саме
    stage._flatKey = key; stage._flatLook = look;
    clearTimeout(stage._flatTimer);
    if (!st.bgImage || moves(st.bgImage) || !(W * px >= 1)) { cv.width = cv.height = 1; return; }
    stage._flatTimer = setTimeout(async () => {   // повзунок ще рухають — чекаємо, доки зупиниться
      try {
        const img = new Image(); img.src = st.bgImage; await img.decode();
        if (stage._flatKey !== key) return;
        drawFlat(cv, img, st, W, H, px);
        stage.classList.add('sv-flatted');
      } catch (e) { console.warn('фон', e); }   // не вийшло — лишається фон через CSS
    }, wait);
  }
  function drawFlat(cv, img, st, W, H, px) {
    cv.width = Math.round(W * px); cv.height = Math.round(H * px);
    // пам'ять процесора, а не відеокарти: після збою драйвера картинка не зникне
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.scale(cv.width / W, cv.height / H);
    g.fillStyle = st.bgColor; g.fillRect(0, 0, W, H);
    const k = H / 1080, blur = clamp(st.bgBlur, 0, 60, 0) * k, sat = clamp(st.bgSaturate, 0, 200, 100), m = blur ? Math.ceil(blur * 3) : 0;
    const w = W + 2 * m, h = H + 2 * m, z = Math.max(w / img.naturalWidth, h / img.naturalHeight), iw = img.naturalWidth * z, ih = img.naturalHeight * z;
    g.imageSmoothingQuality = 'high';
    g.filter = [blur ? `blur(${(blur * px).toFixed(1)}px)` : '', sat !== 100 ? `saturate(${sat}%)` : ''].join(' ').trim() || 'none';
    g.drawImage(img, (W - iw) / 2, (H - ih) / 2, iw, ih);
    g.filter = 'none';
    g.globalAlpha = clamp(st.bgDim, 0, 1, 0); g.fillStyle = st.bgDimColor || '#000'; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
    const v = clamp(st.bgVignette, 0, 100, 0) / 100;
    if (v) {
      g.translate(W / 2, H / 2); g.scale(W / 2, H / 2);
      const r = g.createRadialGradient(0, 0, 0.45, 0, 0, 1.35);
      r.addColorStop(0, rgba(st.bgDimColor, 0)); r.addColorStop(1, rgba(st.bgDimColor, v.toFixed(2)));
      g.fillStyle = r; g.fillRect(-1, -1, 2, 2);
    }
  }

  // фон, затемнення й віньєтка — лише коли змінився вигляд, а не на кожен слайд
  function paintBackground(stage, st, H) {
    const bg = stage.querySelector('.sv-bg');
    bg.style.backgroundColor = st.bgColor;
    bg.style.backgroundImage = st.bgImage ? `url("${st.bgImage}")` : 'none';
    // розмиття й насиченість — лише для фото; розмите фото трохи ширше за екран, щоб краї не світлішали
    const k = H / 1080;
    const blur = st.bgImage ? clamp(st.bgBlur, 0, 60, 0) * k : 0;
    const sat = st.bgImage ? clamp(st.bgSaturate, 0, 200, 100) : 100;
    bg.style.filter = [blur ? `blur(${blur.toFixed(1)}px)` : '', sat !== 100 ? `saturate(${sat}%)` : ''].join(' ').trim();
    bg.style.inset = blur ? -Math.ceil(blur * 3) + 'px' : '';
    const dim = stage.querySelector('.sv-dim');
    dim.style.backgroundColor = st.bgDimColor || '#000';
    dim.style.opacity = st.bgImage ? st.bgDim : 0;
    const v = clamp(st.bgVignette, 0, 100, 0) / 100;
    stage.querySelector('.sv-vig').style.background = v ? `radial-gradient(ellipse closest-side at center, ${rgba(st.bgDimColor, 0)} 45%, ${rgba(st.bgDimColor, v.toFixed(2))} 135%)` : 'none';
  }

  // state: { mode: 'text' | 'clear' | 'black', slide: {text, ref, kind, title}, style }
  function render(container, state, opts = {}) {
    const W = opts.width || container.clientWidth || 1920;
    const H = opts.height || container.clientHeight || 1080;
    const st = Object.assign({}, DEFAULT_STYLE, (state && state.style) || {});
    const stage = ensureStage(container, W, H);
    container.__svLast = [state, opts];
    ensureFont(st, () => { stage._styleKey = null; const [s2, o2] = container.__svLast || []; render(container, s2, { ...(o2 || {}), animate: false }); });
    let s = 1;
    if (opts.scaleTo) {
      s = opts.scaleTo.clientWidth / W;
      stage.style.transform = `scale(${s})`;
      stage.style.transformOrigin = '0 0';
      opts.scaleTo.style.height = H * s + 'px';
    }
    const styleKey = JSON.stringify(st) + W + 'x' + H;
    if (stage._bgKey !== styleKey) { stage._bgKey = styleKey; paintBackground(stage, st, H); }
    stage.classList.toggle('sv-own', !!opts.player);
    flatBackground(stage, st, W, H, s * (window.devicePixelRatio || 1));
    stage.querySelector('.sv-black').style.opacity = state && state.mode === 'black' ? 1 : 0;

    const slide = state && state.mode === 'text' ? frameOf(state.slide) : null;
    const key = slide ? JSON.stringify([slide.text, slide.ref, slide.title, slide.media && [slide.media.kind, slide.media.url, slide.media.thumb], slide.countdownTime, slide.countdownTitle, slide.countdownMsg]) : '';
    const tkey = slide && slide.media ? JSON.stringify([slide.media.rot, slide.media.zoom, slide.media.px, slide.media.py, slide.media.fit, slide.media.w, slide.media.h]) : '';
    if (stage._key === key && stage._styleKey === styleKey) {
      // змінився лише поворот/масштаб/зсув — пересунути наявне зображення без перемальовування
      if (stage._tkey !== tkey) {
        stage._tkey = tkey;
        const front = stage.querySelector(stage._front === 'a' ? '.sv-a' : '.sv-b');
        const img = front && front.querySelector('.sv-img');
        if (img && slide && slide.media) placeMedia(img, slide.media, W, H);
      }
      return;
    }
    stage._tkey = tkey;
    const animate = st.transition && opts.animate && stage._key !== key && !(slide && slide.kind === 'countdown');
    stage._key = key; stage._styleKey = styleKey;

    const a = stage.querySelector('.sv-a'), b = stage.querySelector('.sv-b');
    if (animate) {
      const front = stage._front === 'a' ? a : b;
      const back = stage._front === 'a' ? b : a;
      fill(back, slide, st, H, W, opts.player);
      back.style.opacity = 1; front.style.opacity = 0;
      stage._front = stage._front === 'a' ? 'b' : 'a';
    } else {
      const front = stage._front === 'a' ? a : b;
      const back = stage._front === 'a' ? b : a;
      fill(front, slide, st, H, W, opts.player);
      front.style.transition = 'none'; back.style.transition = 'none';
      front.style.opacity = 1; back.style.opacity = 0; back.innerHTML = '';
      void front.offsetHeight;
      front.style.transition = ''; back.style.transition = '';
    }
  }

  window.SV = { render, DEFAULT_STYLE, frameOf, loopIndex, fmtTime, placeMedia, coverZoom };
})();
