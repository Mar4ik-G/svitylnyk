const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = require('./shot.js');
const FONT = process.platform === 'darwin' ? 'Georgia' : 'DejaVuSerif';
module.exports = async ({ control, output, quitSafely, dataFile }) => {
  const wc = control().webContents;
  const js = c => wc.executeJavaScript(`(async () => { ${c} })()`);
  const oj = c => output().webContents.executeJavaScript(`(async () => { ${c} })()`);
  const res = []; const check = (n, ok, i = '') => { res.push(!!ok); console.log(`${ok ? '✅' : '❌'} ${n}${i !== '' ? ' — ' + i : ''}`); };
  const outText = `const l = [...document.querySelectorAll('#out .sv-layer')].find(x => getComputedStyle(x).opacity === '1'); return l && l.querySelector('.sv-text')`;
  await js(`closeHelp(); $('helpModal').classList.add('hidden'); setTab('songs'); await loadItem({ type: 'song', id: data.songs[0].id }); goLive(0, 0);`);
  await sleep(1200);
  check('Стандартний шрифт Montserrat завантажено у вікні телевізора', await oj(`await document.fonts.ready; return document.fonts.check('700 40px "Montserrat"', 'Аїґ')`));
  const cs = await oj(`const t = (() => { ${outText} })(); const c = getComputedStyle(t); return [c.fontFamily, c.fontWeight]`);
  check('Текст на телевізорі — Montserrat 700', cs[0].replace(/"/g, '').startsWith('Montserrat') && cs[1] === '700', cs.join(' '));
  await js(`openStyleWin()`); await sleep(500);
  const cnt = await js(`return [$('fontPick').querySelectorAll('.fp').length, $('fontPick').querySelectorAll('.fg').length, $('swStage').querySelector('.sv-text') ? 1 : 0]`);
  check('Вікно: список шрифтів по групах і великий перегляд', cnt[0] >= 22 && cnt[1] >= 4 && cnt[2] === 1, cnt.join(' / '));
  // вибір шрифту
  await js(`[...$('fontPick').querySelectorAll('.fp')].find(b => b.dataset.f === 'Playfair Display').click()`);
  await sleep(1200);
  const pf = await oj(`const t = (() => { ${outText} })(); return getComputedStyle(t).fontFamily`);
  check('Вибраний шрифт одразу на телевізорі', pf.startsWith('"Playfair Display"'), pf);
  check('Шрифт справді завантажився (не підмінився)', await oj(`return document.fonts.check('700 40px "Playfair Display"', 'Аїґ') && [...document.fonts].some(f => f.family.includes('Playfair') && f.status === 'loaded')`));
  // тонкі налаштування
  await js(`const set = (id, v) => { const el = $(id); el.value = v; el.dispatchEvent(new Event('input')); };
    set('st-fontWeight', 400); set('st-letterSpacing', 10); set('st-textWidth', 60); set('st-outlineWidth', 2); set('st-shadowStrength', 0);
    $('st-italic').checked = true; $('st-italic').dispatchEvent(new Event('change'));
    document.querySelector('.seg[data-st="align"] button[data-v="left"]').click();`);
  await sleep(500);
  const t = await oj(`const t = (() => { ${outText} })(); const c = getComputedStyle(t); return { w: c.fontWeight, st: c.fontStyle, ls: c.letterSpacing, fs: parseFloat(c.fontSize), mw: t.style.maxWidth, stroke: c.webkitTextStrokeWidth, sh: c.textShadow, al: getComputedStyle(t.parentElement).textAlign }`);
  check('Товщина, курсив, міжлітерний, ширина, контур, тінь, вирівнювання', t.w === '400' && t.st === 'italic' && parseFloat(t.ls) > 0 && t.mw === '60%' && parseFloat(t.stroke) > 0 && t.sh === 'none' && t.al === 'left', JSON.stringify(t));
  check('Підписи повзунків зрозумілі', await js(`return $('st-fontWeight').parentElement.querySelector('span').textContent === 'Звичайний' && $('st-textWidth').parentElement.querySelector('span').textContent === '60%'`));
  // готові стилі шрифту
  await js(`[...$('swFontPresets').querySelectorAll('button')].find(b => b.textContent === 'Строгий').click()`); await sleep(1000);
  const o = await oj(`const t = (() => { ${outText} })(); const c = getComputedStyle(t); return [c.fontFamily, t.textContent.slice(0, 12)]`);
  check('Готовий стиль «Строгий»: Oswald, великі літери', o[0].replace(/"/g, '').startsWith('Oswald') && o[1] === o[1].toUpperCase(), o.join(' | '));
  check('Повзунок товщини в межах шрифту (Oswald 200–700)', await js(`return $('st-fontWeight').max === '700'`));
  // однотовщинний шрифт
  await js(`chooseFont('Marck Script')`);
  check('Для шрифту з однією товщиною повзунок вимкнено', await js(`return $('st-fontWeight').disabled && style().fontWeight === 400`));
  // власний шрифт
  await js(`await addCustomFonts(['${process.platform === 'darwin' ? '/System/Library/Fonts/Supplemental/Georgia.ttf' : '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf'}'])`);
  await sleep(1500);
  const cf = await js(`return data.customFonts[0] && [data.customFonts[0].name, style().fontFamily, style().fontUrl]`);
  check('Свій шрифт (.ttf) додано і вибрано', cf && cf[0] === FONT && cf[1] === FONT && cf[2].startsWith('svmedia://'), JSON.stringify(cf));
  check('Свій шрифт працює на телевізорі', await oj(`return [...document.fonts].some(f => f.family.replace(/"/g, '') === '${FONT}' && f.status === 'loaded')`));
  // автозменшення з новим шрифтом: довгий текст влазить
  await js(`showSample('long'); chooseFont('Unbounded'); const s = style(); s.fontSize = 160; s.letterSpacing = 0; s.textWidth = 100; s.italic = false; s.uppercase = false; syncStyleInputs(); onStyleChange();`);
  await sleep(1500);
  check('Довгий текст з широким шрифтом влазить у перегляд', await js(`const st = $('swStage').querySelector('.sv-stage'); const t = st.querySelector('.sv-layer[style*="opacity: 1"] .sv-text') || st.querySelector('.sv-text'); const r = t.getBoundingClientRect(), b = $('swStage').getBoundingClientRect(); return r.bottom <= b.bottom + 1 && r.top >= b.top - 1 && r.right <= b.right + 1`));
  // перенесення старих налаштувань
  const mig = await js(`const d = { songs: [], settings: { style: { fontFamily: 'Arial', bold: false, shadow: false, outline: true } } }; normalizeData(d); return d.settings.style`).catch(e => 'ERR ' + e.message);
  check('Старі налаштування переносяться (жирний/тінь/контур)', mig && mig.fontFamily === 'Arial' && mig.fontWeight === 400 && mig.shadowStrength === 0 && mig.outlineWidth === 1, JSON.stringify(mig && [mig.fontFamily, mig.fontWeight, mig.shadowStrength, mig.outlineWidth]));
  // скріншоти
  await js(`chooseFont('Montserrat'); Object.assign(style(), { fontWeight: 700, italic: false, uppercase: false, letterSpacing: 0, textWidth: 100, outlineWidth: 0, shadowStrength: 70, align: 'center', fontSize: 90 }); showSample('song'); $('fontPick')._scrolled = false; syncStyleInputs(); onStyleChange(); renderFontPick();`);
  await sleep(1200);
  await shot(control(), 'shot-40-stylewin');
  await js(`[...$('swFontPresets').querySelectorAll('button')].find(b => b.textContent === 'Святковий').click(); [...$('swPresets').querySelectorAll('button')].find(b => b.textContent.includes('Тепло')).click(); showSample('bible');`);
  await sleep(1200);
  await shot(control(), 'shot-41-stylewin2');
  await js(`closeStyleWin()`);
  check('Esc/закриття працює, помилок немає', (await js('return window.__errCount || 0')) === 0);
  await js(`flushSave()`);
  const saved = JSON.parse(fs.readFileSync(dataFile(), 'utf8'));
  check('Стиль і шрифти збережено', saved.settings.style.fontFamily === 'Playfair Display' && saved.customFonts.length === 1);
  console.log(res.every(Boolean) ? 'STYLE PASS' : 'STYLE FAIL');
  await quitSafely();
};
