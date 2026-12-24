#!/usr/bin/env python3
"""Збирає bibles/uk_kulish.json: повний текст, звична нумерація віршів, сучасний правопис.

    python3 -I tools/bible/kulish.py СТАРИЙ.json EBIBLE.txt BOLLS.json ОГІЄНКО.json VESUM.txt ВИХІД.json [ЗВІТ.txt]

СТАРИЙ   — попередній bibles/uk_kulish.json (git show 8bd4c73:bibles/uk_kulish.json);
EBIBLE   — ukr1871_vpl.txt з ebible.org (рядки «GEN 1:1 текст»), повний текст;
BOLLS    — bolls.life/static/translations/UKRK.json, третя копія того самого видання;
ОГІЄНКО  — bibles/uk_ohienko.json: звідси кількість віршів у розділах і написання імен;
VESUM    — перелік словоформ української мови (github.com/brown-uk/dict_uk, dict_corp_vis.txt).

1. Текст: де три копії розходяться, береться слово, якого більшість (або яке знає словник).
   У СТАРОМУ бракувало 140 віршів — вони з EBIBLE.
2. Нумерація: у виданні 1903 р. подекуди два вірші злито в один; SPLIT і JOIN розводять їх
   так, як пронумеровано в інших перекладах програми.
3. Правопис: kulish_words.py.
"""
import json, re, sys, os
from collections import Counter
from difflib import SequenceMatcher
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from textdiff import WORD, flat
from kulish_words import Speller

BOOKS = 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SOL ISA JER LAM EZE DAN HOS JOE AMO OBA JON MIC NAH HAB ZEP HAG ZEC MAL MAT MAR LUK JOH ACT ROM 1CO 2CO GAL EPH PHI COL 1TH 2TH 1TI 2TI TIT PHM HEB JAM 1PE 2PE 1JO 2JO 3JO JUD REV'.split()
GAP = '(у джерелі цього перекладу вірш відсутній)'

# вірш видання → з яких слів починається наступний
SPLIT = [
 ('GEN', 3, 1, 'І каже жінка змієві'), ('GEN', 6, 20, 'Ти ж возьми'), ('GEN', 48, 21, 'Я ж тобі над брати'),
 ('LEV', 6, 22, 'Нїякої ж жертви'), ('LEV', 14, 55, 'і про опухлину'), ('LEV', 14, 55, 'щоб навчати'), ('LEV', 17, 15, 'Коли ж не повипирає'),
 ('NUM', 8, 25, 'може він помагати'), ('NUM', 14, 44, 'І зійшли з гори'), ('NUM', 15, 40, 'Я Господь, Бог ваш, що вивів'),
 ('NUM', 20, 28, 'І побачила вся громада'), ('NUM', 25, 17, 'бо по ворожи'), ('NUM', 27, 18, 'і постав його перед'), ('NUM', 27, 22, 'і положив руки'),
 ('DEU', 16, 21, 'не став стовпів'), ('DEU', 24, 21, 'Годиться тобі памятати'), ('DEU', 32, 51, 'Тим же то бачити'), ('DEU', 34, 11, 'кріпкої руки'),
 ('JOB', 21, 32, 'за ним ійде товпа'), ('PRO', 30, 30, 'кінь і козел'),
 ('PSA', 13, 5, 'Сьпівати му Господеві'), ('PSA', 24, 9, 'Хто ж він, той царь'), ('PSA', 29, 7, 'голос Господень пустиню'), ('PSA', 54, 4, 'Він відверне лихо'),
 ('PSA', 89, 51, 'Благословен Господь по віки'), ('PSA', 106, 47, 'Благословен Господь, Бог'),
 ('2CO', 13, 12, 'Витають вас'), ('PHI', 3, 20, 'котрий переобразить'), ('PHM', 1, 23, 'Марко, Аристарх'),
]
# ці вірші видання — продовження попереднього
JOIN = {('LEV', 5, 25), ('NUM', 23, 18), ('NUM', 27, 19), ('DEU', 29, 2), ('1SA', 20, 43), ('2SA', 2, 5), ('1KI', 22, 44),
        ('PSA', 60, 2), ('PSA', 60, 3), ('PSA', 127, 6), ('ISA', 9, 22), ('3JO', 1, 15)}
# місця, яких у виданні справді нема (книга, розділ, вірш у звичній нумерації)
ABSENT = {('LEV', 21, 24), ('SOL', 1, 1), ('PSA', 148, 14)}

# описки, спільні для всіх копій, і місця, де правило помиляється: (книга, розділ, вірш, було, стало) — після осучаснення
FIXES = [
 ('GEN', 7, 11, 'шести сотьному', 'шестисотному'), ('EXO', 36, 8, 'с херувамами', 'з херувимами'), ('NUM', 16, 2, 'з намениті', 'знамениті'), ('NUM', 33, 28, 'руши ли', 'рушили'),
 ('JOS', 13, 1, 'Я к же', 'Як же'), ('1CH', 16, 6, 'по всячасно', 'повсячасно'), ('EST', 4, 11, 'в нутрішній', 'внутрішній'), ('JER', 30, 20, 'С іни', 'Сини'), ('JER', 51, 45, 'Вихо ді', 'Виходи'),
 ('EZE', 31, 1, 'О динадцятого', 'Одинадцятого'), ('EZE', 37, 5, 'Та к говорить', 'Так говорить'), ('MAT', 1, 18, 'Різд во', 'Різдво'), ('EXO', 36, 8, 'пупуру', 'пурпуру'), ('ROM', 11, 33, 'не довідомі', 'недовідомі'),
]

def load(old, ebible, bolls):
    o = {}
    data = json.load(open(old, encoding='utf-8'))
    for bi, b in enumerate(data['books']):
        for ci, ch in enumerate(b['chapters']):
            for vi, t in enumerate(ch):
                if 'вірш відсутній' not in t: o[BOOKS[bi], ci + 1, vi + 1] = re.sub(r'\s+', ' ', t).strip()
    e = {}
    for line in open(ebible, encoding='utf-8'):
        m = re.match(r'(\w{3}) (\d+):(\d+)\S* (.*)', line.strip())
        if m: e[m[1], int(m[2]), int(m[3])] = re.sub(r'\s+', ' ', m[4]).strip()
    b = {}
    for v in json.load(open(bolls, encoding='utf-8')):
        if 1 <= v['book'] <= 66: b[BOOKS[v['book'] - 1], v['chapter'], v['verse']] = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', v['text'])).strip()
    return data, o, e, b

def key(t): return ' '.join(WORD.findall(flat(t).lower()))

def vote(o, e, b, ok, log):
    """Повний текст (за нумерацією EBIBLE): основа — наш старий, а де його нема — EBIBLE."""
    where = {}
    for k, t in o.items(): where.setdefault((k[0], key(t)), []).append(k)
    out = {}
    for k, et in e.items():
        mine = o.get(k)
        if mine is None or SequenceMatcher(None, key(mine), key(et)).ratio() < .8:
            near = [x for x in where.get((k[0], key(et)), []) if abs(x[1] - k[1]) <= 1]
            mine = o[near[0]] if near else None
        others = [x for x in (et, b.get(k)) if x]
        if mine is None:
            log.append(f'ВІДНОВЛЕНО {k[0]} {k[1]}:{k[2]} {et}')
            mine = others[0]; others = others[1:]
        ms = list(WORD.finditer(mine)); res = [m.group() for m in ms]
        cands = [Counter() for _ in ms]
        for alt in others:
            aw = [m.group() for m in WORD.finditer(alt)]
            if SequenceMatcher(None, key(mine), key(alt)).ratio() < .8: continue
            for tag, i1, i2, j1, j2 in SequenceMatcher(None, [flat(w).lower() for w in res], [flat(w).lower() for w in aw], autojunk=False).get_opcodes():
                if tag == 'replace' and i2 - i1 == j2 - j1:
                    for i, j in zip(range(i1, i2), range(j1, j2)): cands[i][aw[j]] += 1
                elif tag != 'equal': log.append(f'РОЗБІЖНІСТЬ {k[0]} {k[1]}:{k[2]} {res[i1:i2]} / {aw[j1:j2]}')
        t = mine
        for i in range(len(ms) - 1, -1, -1):
            for w, n in cands[i].most_common(1):
                a, c = ok(res[i]), ok(w)
                if (n == 2 and (c or not a)) or (c and not a):
                    log.append(f'СЛОВО {k[0]} {k[1]}:{k[2]} {res[i]} → {w}')
                    t = t[:ms[i].start()] + w + t[ms[i].end():]
        out[k] = t
    return out

def renumber(text, sizes, log):
    """→ {книга: [[вірш,…],…]} за звичною нумерацією"""
    books = {}
    for bk in BOOKS:
        pieces = []
        for k in sorted(k for k in text if k[0] == bk):
            parts, t = [], text[k]
            for s in [s for s in SPLIT if s[:3] == k]:
                at = t.find(s[3])
                if at < 0: sys.exit(f'Нема «{s[3]}» у {k}: {t}')
                parts.append(t[:at].strip()); t = t[at:]
            parts.append(t.strip())
            if k in JOIN: pieces[-1] += ' ' + parts.pop(0)
            pieces += parts
        it, chapters = iter(pieces), []
        for c, n in enumerate(sizes[bk], 1):
            chapters.append([GAP if (bk, c, v) in ABSENT else next(it, None) for v in range(1, n + 1)])
        left = list(it)
        if left or any(v is None for ch in chapters for v in ch):
            sys.exit(f'{bk}: не сходиться кількість віршів ({len(left)} зайвих, {sum(v is None for ch in chapters for v in ch)} бракує)')
        books[bk] = chapters
    return books

AUX = r"(мемось|мемося|метесь|метеся|муться|меться|мешся|мемо|мете|муть|меть|мусь|муся|меш|мем|ме|му)"
def respell(t, sp, is_name, seen):
    """Осучаснює один вірш."""
    t = t.replace('‟', '“').replace('ʼ', "'").replace('’', "'")
    t = re.sub(r'\s+', ' ', t).strip()
    # випущене «о» та «і»: одно 'дного, 'біймуть, 'д горі
    t = re.sub(r"(?<![^\W\d_])'(?=дн(?:ого|ому|им|а|е|ій)\b|бі[йм]|ді[йб]|ві[йд])", 'о', t)
    t = re.sub(r"(?<![^\W\d_])'д(?= )", 'ід', t)
    t = re.sub(r"(?<![^\W\d_])'(?=к |[^\W\d_])", '', t)
    # описки набору: «держатя меш», «хрестите ме», «брати собі муть», «розпадає ся»
    t = re.sub(r"\b(держа|хрести|кривди|вагонї)т[яе] (?=(?:меш|мете|ме)\b)", r'\1ти ', t)
    t = t.replace('брати собі муть', 'брати муть собі').replace('розпадає ся', 'розпадаєть ся')
    # «покорили б ся» → «покорили ся б»
    t = re.sub(r"(?i)\b([^\W\d_]+л[аои]) (ж|б) ся\b", r"\1 ся \2", t)
    # «бояти меть ся» → «боятиметься», «робити меш» → «робитимеш»
    t = re.sub(rf"(?i)\b([^\W\d_]+(?:ти|ть|чи))(ся|сь|) ((?:ж|же|бо|б) )?{AUX}( ся)?(?![^\W\d_'])", future, t)
    t = re.sub(r"(?i)\b(ме|му)ть ся\b", r"\1ться", t)
    # «святить ся» → «святиться»
    def refl(m):
        w = m[1]
        if re.search(r"(?i)(є|е|и|ї|у|ю|а|я|і)(ть|ш|м|мо|в|ла|ло|ли|ти)$|те$|[сг]л[оаи]$|[бвгґджзклмнпрстфхцчшщ]$|[йїьуюиі]$|вши$|чи$|но$|[іи]м$|іте$|сте$|м[оия]$", w) and w.lower() not in NOT_VERB: return w + 'ся'
        seen['?ся'][w] += 1
        return m[0]
    t = re.sub(r"\b([^\W\d_']+(?:'[^\W\d_]+)?) ся\b", refl, t)
    t = re.sub(r"(?i)\b(хто|що|як|який|яка|яке|які|якого|якому|яким|якої|якій|якою|яку|яких|якими|де|коли|куди|кого|кому|ким|чого|чому|чим|чий|чия|чиє|звідки|скільки) небудь\b", r"\1-небудь", t)
    def one(m):
        w = m.group(); low = w.lower()
        new, how = sp.word(low, is_name(low))
        seen['слова'][low, new, how] += 1
        if w.isupper() and len(w) > 1: return new.upper()
        return new[:1].upper() + new[1:] if w[0].isupper() else new
    t = WORD.sub(one, t)
    t = re.sub(r"\s+([,.;:!?])", r"\1", t)
    return t

NOT_VERB = set('і й а та що ж же б би бо в у на з за до по од від як так се сей вся уся ні не для при над під перед між об то ти він вона воно вони ми ви кому чим всім проте'.split())
def future(m):
    stem, refl, part, aux, sya = m[1], m[2], m[3] or '', m[4].lower(), m[5]
    if not refl and re.search(r"(?i)(ся|сь)$", stem): refl = stem[-2:]; stem = stem[:-2]
    if aux.endswith(('сь', 'ся')): refl, aux = 'ся', aux[:-2]
    if sya: refl = 'ся'
    if aux in ('меть', 'мет'): aux = 'меть' if refl else 'ме'
    if refl and aux == 'ме': aux = 'меть'
    if stem.endswith('ть'): stem = stem[:-1] + 'и'
    aux = {'мем': 'мемо'}.get(aux, aux)
    return stem + aux + ('ся' if refl else '') + (' ' + part.strip() if part else '')

def main(old, ebible, bolls, ohienko, vesum, out, report=None):
    std, alt = set(), set()
    for line in open(vesum, encoding='utf-8'):
        p = line.strip().split(' ', 2)
        if len(p) > 1: (alt if re.search(r':(alt|bad|err)\b', p[1]) else std).add(p[0].lower().replace('’', "'"))
    ohi = json.load(open(ohienko, encoding='utf-8'))
    freq = Counter(w.lower() for b in ohi['books'] for ch in b['chapters'] for t in ch for w in WORD.findall(flat(t)))
    sp = Speller(std, alt, freq)
    data, o, e, b = load(old, ebible, bolls)
    log = []
    def ok(w):
        x, how = sp.word(flat(w).lower(), False)
        return how != 'fallback'
    text = vote(o, e, b, ok, log)
    # скільки віршів у розділі — як у старому файлі (звична нумерація)
    sizes = {BOOKS[i]: [len(ch) for ch in bk['chapters']] for i, bk in enumerate(data['books'])}
    books = renumber(text, sizes, log)
    cap, tot = Counter(), Counter()
    for t in text.values():
        for m in WORD.finditer(t):
            low = m.group().lower(); tot[low] += 1; cap[low] += m.group()[0].isupper() and not re.search(r'(^|[.!?:„"“] ?)$', t[:m.start()][-3:])
    is_name = lambda low: cap[low] >= tot[low] * .5 and cap[low] > 0
    seen = {'слова': Counter(), '?ся': Counter()}
    for i, bk in enumerate(data['books']):
        chs = [[v if v == GAP else respell(v, sp, is_name, seen) for v in ch] for ch in books[BOOKS[i]]]
        for f in FIXES:
            if f[0] != BOOKS[i]: continue
            t = chs[f[1] - 1][f[2] - 1]
            if f[3] not in t: sys.exit(f'Нема «{f[3]}»: {f[0]} {f[1]}:{f[2]} {t}')
            chs[f[1] - 1][f[2] - 1] = t.replace(f[3], f[4])
        bk['chapters'] = chs
    json.dump(data, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    how = Counter()
    for (a, x, h), n in seen['слова'].items(): how[h if isinstance(h, str) else 'правило'] += n
    print('Віршів:', sum(len(c) for bk in data['books'] for c in bk['chapters']), '· відновлено:', sum(l.startswith('ВІДН') for l in log), '· слів узято з інших копій:', sum(l.startswith('СЛОВО') for l in log))
    print(dict(how))
    if report:
        with open(report, 'w', encoding='utf-8') as f:
            f.write('\n'.join(log) + '\n\n== ся окремо\n' + ' '.join(f'{w}{n}' for w, n in seen['?ся'].most_common()) + '\n\n== слова\n')
            for (a, x, h), n in sorted(seen['слова'].items(), key=lambda t: (str(t[0][2]), -t[1])):
                f.write(f'{h}\t{n}\t{a}\t{x}\t{"ім" if is_name(a) else ""}\n')

if __name__ == '__main__':
    if len(sys.argv) not in (7, 8): sys.exit(__doc__)
    main(*sys.argv[1:])
