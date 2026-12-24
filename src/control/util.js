// Дрібні помічники: елемент за id, екранування, відмінки, дати, розкладка клавіатури.
import { guard } from './errors.js';

export const $ = id => document.getElementById(id);
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// Набрано не в тій розкладці: «dtkbrf» → «велика» (укр./рос.), «мук» → «ver»
const EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`";
const UK = "йцукенгшщзхїфівапролджєячсмитьбю'";
const RU = "йцукенгшщзхъфывапролджэячсмитьбюё";
const mapStr = (q, from, to) => [...q].map(c => { const i = from.indexOf(c); return i < 0 ? c : to[i]; }).join('');
export function layoutVariants(q) {
  q = (q || '').toLowerCase();
  const out = new Set([q]);
  if (/[a-z;'\[\],.`]/.test(q)) { out.add(mapStr(q, EN, UK)); out.add(mapStr(q, EN, RU)); }
  if (/[а-яіїєґё]/.test(q)) { out.add(mapStr(q, UK, EN)); out.add(mapStr(q, RU, EN)); }
  return [...out].filter(Boolean);
}
export const normTitle = s => (s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function plural(n, one, few, many) { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many; }
export function fmtWhen(t) {
  const d = new Date(t), now = new Date();
  const time = d.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
  const day0 = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day0(now) - day0(d)) / 864e5);
  if (diff === 0) return 'сьогодні ' + time;
  if (diff === 1) return 'вчора ' + time;
  return d.toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' }) + ' ' + time;
}
export const fmtDur = s => SV.fmtTime(s || 0);
export const fmtSize = b => b > 1e9 ? (b / 1e9).toFixed(1) + ' ГБ' : b > 1e6 ? Math.round(b / 1e6) + ' МБ' : Math.max(1, Math.round(b / 1e3)) + ' КБ';

export const on = (id, ev, fn) => { $(id)[ev] = guard(fn); };
