// Чи впізнає ШІ (DeepSeek) місце з Біблії в розшифровці проповіді — особливо там, де локальний пошук мовчить.
//   DEEPSEEK_API_KEY=… node tests/ai-refs.js [--mode=fast|think|pro] [--only=hard] [-v]
// Фрази — з tests/quotes-unit.js (цитати й «звичайна мова») плюс складні перекази нижче.
// Ціна рахується за піковим тарифом; у неділю й увечері вона вдвічі менша.
'use strict';
const KEY = process.env.DEEPSEEK_API_KEY;
if (!KEY) { console.error('Задайте ключ: DEEPSEEK_API_KEY=… node tests/ai-refs.js'); process.exit(2); }
const arg = (n, d) => (process.argv.find(a => a.startsWith(`--${n}=`)) || '').split('=')[1] || d;
const V = process.argv.includes('-v');

// тестові фрази й локальний індекс беремо з тесту цитат, не друкуючи його результатів
const log = console.log; console.log = () => {};
const { YES, NO, YES2, NO2, ix, Q } = require('./quotes-unit.js');
console.log = log; process.exitCode = 0;
const bible = require('../bibles/uk_ohienko.json');

// перекази, яких дослівний пошук не ловить; 'b:c' — підходить будь-який вірш розділу
const HARD = [
  [['8:17'], 'згадайте як Давид вийшов проти Голіафа, хлопчина з пращею і камінцями, а той велетень сміявся з нього'],
  [['39:14', '40:6', '41:9', '42:6'], 'Ісус нагодував п’ять тисяч людей, а в них було лише п’ять хлібів і дві рибини'],
  [['45:13:4', '45:13:5', '45:13:7'], 'любов довго терпить, любов не заздрить, не хвалиться, не гордиться'],
  [['61:4:8', '61:4:16'], 'Бог є любов, і хто перебуває в любові, той перебуває в Богові'],
  [['39:26', '40:14', '41:22', '42:18'], 'Петро тричі відрікся від Ісуса, і тоді заспівав півень, і він вийшов і гірко плакав'],
  [['54:3:16'], 'Павло пише Тимофію, що все Писання богонатхненне і корисне для навчання'],
  [['42:14:2', '42:14:3'], 'в домі мого Отця багато осель, я йду приготувати вам місце'],
  [['1:14'], 'Мойсей простягнув руку над морем, і води розступилися, і народ пройшов посуху'],
  [['44:8:38', '44:8:39'], 'ніщо не може відлучити нас від Божої любові, ні смерть ні життя, ні ангели ні начальства'],
  [['42:8:7'], 'і Ісус каже їм: хто з вас без гріха, перший киньте на неї камінь'],
  [['13:7:14'], 'якщо мій народ впокориться і буде молитися і шукати мого обличчя, то я вилікую їхню землю'],
  [['22:41:10'], 'не бійся, бо я з тобою, не лякайся, бо я твій Бог, я зміцню тебе і допоможу тобі'],
  [['41:10'], 'самарянин побачив його, перев’язав рани, посадив на свого осла і заплатив за нього в заїзді'],
  [['51:5:16', '51:5:17', '51:5:18'], 'завжди радійте, безперестанку моліться, за все дякуйте'],
  [['42:3:3', '42:3:5', '42:3:7'], 'Ісус сказав Никодимові, що людина мусить народитися згори, інакше не побачить Царства'],
  [['18:27:1'], 'Господь моє світло і моє спасіння, то кого ж мені боятися'],
  [['41:15'], 'батько побачив сина ще здалека, побіг, кинувся йому на шию і поцілував його'],
  [['39:5:14', '39:5:13'], 'ви світло для світу, не може сховатися місто що стоїть на верху гори']
];

const BOOKS = 'Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev'.split(' ');
const SYSTEM = `You listen to a live church sermon in Ukrainian or Russian. You get the latest piece of an automatic speech transcript (it has recognition errors and no punctuation).
Decide whether the speaker is quoting, paraphrasing or retelling a specific Bible passage. If so, give the passage; if the speaker only talks about God, faith or church life in general, return an empty list. Never guess from a single common word.
Books are these codes only: ${BOOKS.join(' ')}.
Use English Bible (Hebrew) chapter and verse numbering, also for Psalms. For a retold story give the verse where its key moment is. At most 3 candidates, best first.
Reply in json exactly like: {"refs":[{"book":"John","chapter":3,"verse_start":16,"verse_end":16,"confidence":0.9}]} or {"refs":[]}`;

const MODES = {
  fast: { model: 'deepseek-flash', thinking: { type: 'disabled' } },
  think: { model: 'deepseek-flash', thinking: { type: 'enabled' }, reasoning_effort: 'low' },
  pro: { model: 'deepseek-v4-pro', thinking: { type: 'disabled' } }
};
// $ за 1 млн токенів, піковий тариф: [вхід із кешу, вхід без кешу, вихід]
const PRICE = { 'deepseek-flash': [0.006, 0.3, 1.2], 'deepseek-v4-pro': [0.044, 1.32, 3.96] };
const mode = arg('mode', 'fast'), cfg = MODES[mode];
if (!cfg) { console.error('--mode: ' + Object.keys(MODES).join(' | ')); process.exit(2); }

async function ask(text, tries = 2) {
  const t0 = Date.now();
  const r = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST', signal: AbortSignal.timeout(30000),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
    body: JSON.stringify({ ...cfg, max_tokens: cfg.thinking.type === 'enabled' ? 4000 : 300, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: text }] })
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json(), sec = (Date.now() - t0) / 1000, u = j.usage || {}, p = PRICE[cfg.model];
  const cost = ((u.prompt_cache_hit_tokens || 0) * p[0] + (u.prompt_cache_miss_tokens ?? u.prompt_tokens ?? 0) * p[1] + (u.completion_tokens || 0) * p[2]) / 1e6;
  const raw = (j.choices?.[0]?.message?.content || '').trim();
  if (!raw && tries > 1) return ask(text, tries - 1);   // DeepSeek інколи повертає самі пробіли замість JSON
  let refs = [];
  try { refs = JSON.parse(raw).refs || []; } catch { refs = null; }
  return { refs, raw, sec, cost, usage: u };
}

// відповідь ШІ → наші номери; вигадані книги й вірші відкидаємо
function norm(x) {
  const b = BOOKS.indexOf(String(x.book || '').replace(/\s+/g, '')), c = +x.chapter, v1 = +x.verse_start || 0, v2 = Math.max(+x.verse_end || v1, v1);
  const ch = b >= 0 && bible.books[b].chapters[c - 1];
  if (!ch || v1 > ch.length) return null;
  return { b, c, v1, v2: Math.min(v2, ch.length), conf: +x.confidence || 0, txt: v1 ? ch[v1 - 1] : '' };
}
const fmt = r => `${BOOKS[r.b]} ${r.c}${r.v1 ? ':' + r.v1 + (r.v2 > r.v1 ? '-' + r.v2 : '') : ''} (${r.conf.toFixed(2)})`;
const want = w => { const [b, c, v] = w.split(':'); return `${BOOKS[b]} ${c}${v ? ':' + v : ''}`; };
const fits = (r, want) => want.some(w => { const [b, c, v] = w.split(':').map(Number); return r.b === b && r.c === c && (!v || !r.v1 || (v >= r.v1 && v <= r.v2)); });
const local = s => Q.suggest(ix, s).map(r => `${r.b}:${r.c}:${r.v + 1}`);

async function pool(items, n, f) { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await f(items[k]); } })); return out; }

(async () => {
  const only = arg('only', '');
  const sets = [['складні перекази', HARD, true], ['цитати', [...YES, ...YES2], true], ['звичайна мова', [...NO, ...NO2].map(s => [null, s]), false]].filter(([n]) => !only || n.startsWith(only === 'hard' ? 'склад' : only));
  console.log(`Режим ${mode}: ${cfg.model}, ${cfg.thinking.type === 'enabled' ? 'з роздумами' : 'без роздумів'}\n`);
  const all = []; let bad = 0;
  for (const [name, cases, isRef] of sets) {
    const res = await pool(cases, 4, async ([want, s]) => { try { return { want, s, ...(await ask(s)) }; } catch (e) { return { want, s, err: e.message }; } });
    all.push(...res);
    let found = 0, first = 0, fp = 0, gain = 0;
    console.log(`— ${name} (${cases.length})`);
    for (const r of res) {
      if (r.err) { console.log('   ⚠️ ', r.err, '·', r.s.slice(0, 50)); continue; }
      const refs = (r.refs || []).map(norm).filter(Boolean).filter(x => x.conf >= 0.5);
      if (isRef) {
        const ok = refs.some(x => fits(x, r.want)), loc = local(r.s).some(x => fits({ b: +x.split(':')[0], c: +x.split(':')[1], v1: +x.split(':')[2], v2: +x.split(':')[2] }, r.want));
        if (ok) found++; if (refs[0] && fits(refs[0], r.want)) first++; if (ok && !loc) gain++;
        if (!ok || V) console.log(`   ${ok ? '✅' : '❌'} ${r.sec.toFixed(1)}с ${refs.map(fmt).join(' | ') || '—'} · очікував ${want(r.want[0])} · ${r.s.slice(0, 55)}`);
      } else if (refs.length) { fp++; console.log(`   зайве: ${refs.map(fmt).join(' | ')} · ${r.s.slice(0, 55)}`); }
      if (r.refs === null) console.log('   не JSON:', JSON.stringify(r.raw).slice(0, 120));
    }
    if (isRef) console.log(`   знайшов ${found}/${cases.length}, першим ${first}; з них локальний пошук не знайшов би ${gain}`);
    else console.log(`   зайвих підказок ${fp}/${cases.length}`);
    if (isRef ? found < cases.length * 0.7 : fp > 2) bad++;
  }
  const ok = all.filter(r => !r.err), secs = ok.map(r => r.sec).sort((a, b) => a - b), cost = ok.reduce((s, r) => s + r.cost, 0);
  const tin = ok.reduce((s, r) => s + (r.usage.prompt_tokens || 0), 0) / ok.length, tout = ok.reduce((s, r) => s + (r.usage.completion_tokens || 0), 0) / ok.length;
  if (ok.length) {
    console.log(`\nЧас відповіді: медіана ${secs[secs.length >> 1].toFixed(1)} с, найдовше ${secs[secs.length - 1].toFixed(1)} с`);
    console.log(`Токенів на запит: ~${tin.toFixed(0)} вхід, ~${tout.toFixed(0)} вихід`);
    console.log(`Ціна прогону: ${(cost * 100).toFixed(2)} ¢; одне служіння (~160 запитів): ≈ ${(cost / ok.length * 160 * 100).toFixed(1)} ¢ за піковим тарифом`);
  }
  process.exitCode = bad ? 1 : 0;
})();
