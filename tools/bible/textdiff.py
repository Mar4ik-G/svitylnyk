"""Порівняння двох видань того самого тексту по словах."""
import re, unicodedata
from collections import Counter

WORD = re.compile(r"[^\W\d_]+(?:['’ʼ][^\W\d_]+)*(?:-[^\W\d_]+(?:['’ʼ][^\W\d_]+)*)*")

def flat(s):
    """Без наголосів і з одним апострофом. Довжина рядка може змінитися."""
    s = unicodedata.normalize('NFD', s).replace('\u0301', '').replace('\u0300', '')
    return unicodedata.normalize('NFC', s).replace('’', "'").replace('ʼ', "'")

def words_with_ends(s):
    """[(слово малими, де воно закінчується, що стоїть між ним і наступним)]"""
    s = flat(s) if '\u0301' in unicodedata.normalize('NFD', s) else s
    ms = list(WORD.finditer(s))
    return [(flat(m.group()).lower(), m.end(), s[m.end():ms[i + 1].start()] if i + 1 < len(ms) else s[m.end():])
            for i, m in enumerate(ms)]

def word_diff(a, b):
    """Які слова a відповідають яким словам b: {i: j}. «Терплячий» диф: опори — це
    послідовності з кількох слів, що трапляються по одному разу в обох текстах."""
    pairs = {}
    def grams(x, lo, hi, n):
        c = Counter(tuple(x[i:i + n]) for i in range(lo, hi - n + 1))
        return {tuple(x[i:i + n]): i for i in range(lo, hi - n + 1) if c[tuple(x[i:i + n])] == 1}
    def lis(ps):
        import bisect
        tails, idx, prev = [], [], [None] * len(ps)
        for k, (_, j) in enumerate(ps):
            p = bisect.bisect_left(tails, j)
            if p == len(tails): tails.append(j); idx.append(k)
            else: tails[p] = j; idx[p] = k
            prev[k] = idx[p - 1] if p else None
        out, k = [], idx[-1] if idx else None
        while k is not None: out.append(ps[k]); k = prev[k]
        return out[::-1]
    stack = [(0, len(a), 0, len(b))]
    while stack:
        a1, a2, b1, b2 = stack.pop()
        while a1 < a2 and b1 < b2 and a[a1] == b[b1]: pairs[a1] = b1; a1 += 1; b1 += 1
        while a1 < a2 and b1 < b2 and a[a2 - 1] == b[b2 - 1]: a2 -= 1; b2 -= 1; pairs[a2] = b2
        if a1 >= a2 or b1 >= b2: continue
        for n in (4, 2, 1):
            ga, gb = grams(a, a1, a2, n), grams(b, b1, b2, n)
            anchors = lis(sorted((i, gb[g]) for g, i in ga.items() if g in gb))
            if anchors: break
        if not anchors: continue
        pa, pb = a1, b1
        for i, j in anchors:
            if i < pa or j < pb: continue
            stack.append((pa, i, pb, j)); pairs[i] = j; pa, pb = i + 1, j + 1
        stack.append((pa, a2, pb, b2))
    return pairs
