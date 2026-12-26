// Перевірка й доповнення бази після завантаження (зокрема з давніх версій).
import { uid } from './util.js';
import { MUSIC_DEF } from './music.js';
import { seedStats } from './stats.js';
import { normalizeInvites } from './invites.js';

export const SAMPLE_SONG = {
  title: 'В Тебе я нуждаюсь', author: 'M.Worship', source: 'https://holychords.pro/79698',
  text: `Intro:

1 Куплет:
Вот моё сердце здесь,
Иду к Тебе как есть.
Всё что имею, отдаю!

Вот моя вера, Бог,
С горчичное зерно.
Всё что имею, отдаю!

Пред припев:
В обещаниях Твоих есть надежда!
Края прикоснусь Твоей я одежды!

Припев:
В Тебе я нуждаюсь, о Иисус!
Я жить Тобой жажду, быть там где Ты есть?
Бегу я туда где, Господь, Твоё сердце,
Где славы Твоей я коснусь очень нежно.

2 Куплет:
Ты совершен во всём,
Я знаю, день за днём,
Лишь Ты мне жажду утолишь!

Возлюбленный мой Бог,
Кроме Тебя никто
Не в силах душу напоить!

Пред припев:
В обещаниях Твоих есть надежда!
Края прикоснусь Твоей я одежды!

Припев:
В Тебе я нуждаюсь, о Иисус!
Я жить Тобой жажду, быть там где Ты есть?
Бегу я туда где, Господь, Твоё сердце,
Где славы Твоей я коснусь очень нежно.

Проигрыш:
Ооооо
Я к Тебе прикоснусь.

Бридж:
Вот я! Боже
Яви мне Себя, о Иисус!
До края наполни.
Коснусь я Тебя мой Иисус!`
};

export function normalizeData(d) {
  if (!d || typeof d !== 'object') d = {};
  d.songs = Array.isArray(d.songs) ? d.songs.filter(s => s && typeof s === 'object') : [];
  for (const s of d.songs) { s.id ||= uid(); s.title = String(s.title || 'Без назви'); s.text = String(s.text || ''); s.author = String(s.author || ''); }
  // прибрати дублікати id
  const seen = new Set(); for (const s of d.songs) { if (seen.has(s.id)) s.id = uid(); seen.add(s.id); }
  d.plans = Array.isArray(d.plans) ? d.plans.filter(p => p && Array.isArray(p.items)) : [];
  d.pins = Array.isArray(d.pins) ? [...new Set(d.pins.filter(x => typeof x === 'string' && d.songs.some(s => s.id === x)))] : [];
  d.presentations = Array.isArray(d.presentations) ? d.presentations.filter(p => p && p.id && Array.isArray(p.pages) && p.pages.length) : [];
  for (const p of d.presentations) {
    p.inserts = Array.isArray(p.inserts) ? p.inserts.filter(x => x && x.id && x.book >= 0 && x.ch > 0 && x.v1 > 0) : [];
    p.skip = Array.isArray(p.skip) ? p.skip.filter(u => typeof u === 'string') : [];
    // 2.4: нотатки до слайдів ({ 'p3': 'текст', 'b…': 'текст' })
    p.notes = p.notes && typeof p.notes === 'object' && !Array.isArray(p.notes) ? Object.fromEntries(Object.entries(p.notes).filter(([k, v]) => typeof v === 'string' && v.trim()).map(([k, v]) => [k, v.slice(0, 4000)])) : {};
    PresOrder.ensure(p);   // 2.4: порядок слайдів (старі дані — як було: сторінки по черзі, вставки за after)
  }
  // 2.6: профілі проповідників
  d.preachers = Array.isArray(d.preachers) ? d.preachers.filter(p => p && p.id && typeof p.name === 'string' && p.name.trim()).map(p => ({ id: String(p.id), name: p.name.trim().slice(0, 80), bibleId: String(p.bibleId || '') })) : [];
  normalizeInvites(d);
  d.history = Array.isArray(d.history) ? d.history.filter(h => h && h.item && h.title) : [];
  d.trash = Array.isArray(d.trash) ? d.trash : [];
  d.texts = Array.isArray(d.texts) ? d.texts.filter(x => x && typeof x.text === 'string') : [];
  d.media = Array.isArray(d.media) ? d.media.filter(m => m && m.id && (m.kind === 'text' ? typeof m.text === 'string' : typeof m.file === 'string')) : [];
  d.settings = Object.assign({ maxLines: 0, loopInterval: 10, mediaFit: 'contain', videoAutoplay: true, cdTitle: 'Служіння почнеться через', cdEnd: '', cdMessages: '', cdEvery: 8, cdQuiet: 30, clickerGlobal: true, tab: 'songs', activePlan: null, bibleId: null, showHelp: false }, d.settings || {});
  {
    // перенесення старих налаштувань (жирний / тінь / контур були галочками)
    const old = d.settings.style || {}, mig = {};
    if (old.fontWeight == null && 'bold' in old) mig.fontWeight = old.bold === false ? 400 : 700;
    if (old.outlineWidth == null && 'outline' in old) mig.outlineWidth = old.outline ? 1 : 0;
    if (old.shadowStrength == null && 'shadow' in old) mig.shadowStrength = old.shadow === false ? 0 : 70;
    d.settings.style = Object.assign({}, SV.DEFAULT_STYLE, old, mig);
  }
  d.music = Array.isArray(d.music) ? d.music.filter(t => t && t.id && typeof t.file === 'string') : [];
  for (const k in MUSIC_DEF) if (d.settings[k] == null) d.settings[k] = MUSIC_DEF[k];
  if (!d.stats || typeof d.stats !== 'object' || !d.stats.days || typeof d.stats.days !== 'object') d.stats = seedStats(d);
  d.customFonts = Array.isArray(d.customFonts) ? d.customFonts.filter(f => f && f.name && /^font-[a-z0-9]+\.(ttf|otf|woff2?)$/.test(f.file)) : [];
  return d;
}
