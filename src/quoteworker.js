// Пошук місця за переказом або цитатою — окремий потік, щоб побудова індексу (~1 с) не гальмувала пульт.
importScripts('biblesearch.js', 'quoteindex.js');
let bibles = [], ix = null;
onmessage = e => {
  const m = e.data;
  if (m.add) { bibles = bibles.filter(b => b.id !== m.add.id); bibles.push(m.add); ix = null; return; }
  if (!ix) ix = QuoteIndex.build(bibles);
  postMessage({ id: m.id, hits: m.text ? QuoteIndex.suggest(ix, m.text, m.before).map(x => ({ b: x.b, c: x.c, v: x.v })) : [] });
};
