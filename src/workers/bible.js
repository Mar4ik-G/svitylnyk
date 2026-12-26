// Пошук у Біблії в окремому потоці: переклади (по 5 МБ) та індекси живуть тут і не гальмують пульт.
//   search — розумний пошук за словами (biblesearch.js), quote — місце за переказом зі слуху (quoteindex.js).
// Для кожної справи вікно пульта запускає свій примірник, див. src/control/bible-worker.js.
importScripts('../biblesearch.js', '../quoteindex.js');

let list = [];              // { id, name, lxx, url }
const cache = new Map();    // id → { id, bible, lxxPsalms }
let quotes = null;

async function load(b) {
  if (!cache.has(b.id)) cache.set(b.id, { id: b.id, url: b.url, bible: await (await fetch(b.url)).json(), lxxPsalms: b.lxx });
  return cache.get(b.id);
}
// переклад для показу — першим; зіпсований чи видалений файл не заважає решті
async function bibles(display) {
  const order = [...list].sort((a, b) => (b.id === display) - (a.id === display)), out = [];
  for (const b of order) { try { out.push(await load(b)); } catch (e) { cache.delete(b.id); console.warn('переклад', b.id, e.message); } }
  return out;
}

const gap = t => !t || t.startsWith('(у джерелі');
/** variants — запит і він же в іншій розкладці клавіатури; scope і номери розділів — як в Огієнка (канонічні) */
async function search({ variants, display, scope, boost, limit }) {
  const all = await bibles(display), shown = all[0], find = new Map(all.map(b => [b.id, b]));
  let used = variants[0], res = BibleSearch.search(used, all, { scope, limit, boost: new Set(boost) });
  for (const v of variants.slice(1)) {
    if (res.results.length) break;
    const r = BibleSearch.search(v, all, { scope, limit });
    if (r.results.length) { res = r; used = v; }
  }
  const chapterIn = (b, x) => b.lxxPsalms && x.b === 18 ? BibleSearch.hebrewPsalmToSynodal(x.c) : x.c;
  const verse = (b, x) => { const bk = b.bible.books[x.b], ch = bk && bk.chapters[chapterIn(b, x) - 1]; return ch && ch[x.v]; };
  const results = res.results.map(x => {
    const ch = chapterIn(shown, x), via = find.get(x.via), own = verse(shown, x);
    const name = (shown.bible.books[x.b] || via.bible.books[x.b]).name;
    return { b: x.b, ch, v: x.v, ref: `${name} ${ch}:${x.v + 1}`, text: gap(own) ? verse(via, x) || '' : own, via: x.own ? '' : via.bible.name, score: x.score, exists: !!own };
  });
  return { results, stems: res.stems || [], used, changedLayout: used !== variants[0] };
}
async function warm({ display }) { for (const b of await bibles(display)) BibleSearch.indexOf(b.bible); return true; }

async function quote({ text, before }) {
  if (!quotes) { quotes = QuoteIndex.build(await bibles()); cache.clear(); }   // для підказок досить індексу
  return text ? QuoteIndex.suggest(quotes, text, before).map(x => ({ b: x.b, c: x.c, v: x.v })) : [];
}

const OPS = { search, warm, quote, setList(l) { list = l; quotes = null; for (const id of cache.keys()) if (!l.some(b => b.id === id && b.url === cache.get(id).url)) cache.delete(id); } };   // url містить час зміни файлу
let queue = Promise.resolve();   // по черзі: індекс не будується двічі
onmessage = ({ data: { id, op, args } }) => {
  queue = queue.then(async () => {
    try { postMessage({ id, value: await OPS[op](args) }); }
    catch (e) { postMessage({ id, error: e.message || String(e) }); }
  });
};
