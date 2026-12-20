#!/usr/bin/env python3
"""Compare an engine's Arabic against Claude's hand translation on the 300-sentence sample.
Usage: python3 evaluate.py runs/opus/export.jsonl [more exports...]"""
import json, re, sys, collections
sys.path.insert(0, '/home/claude/study')
from pipeline import load_glossary, glossary_hits

AR_DIAC = re.compile(r'[\u064B-\u0652\u0670\u0640]')
def norm(s):
    s = AR_DIAC.sub('', s or '')
    s = re.sub('[إأآا]', 'ا', s).replace('ى', 'ي').replace('ة', 'ه')
    return re.sub(r'\s+', ' ', s).strip()

def chrf(hyp, ref, n=6, beta=2):
    hyp, ref = norm(hyp).replace(' ', ''), norm(ref).replace(' ', '')
    if not hyp or not ref:
        return 0.0
    P = R = 0; k = 0
    for i in range(1, n + 1):
        h = collections.Counter(hyp[j:j + i] for j in range(len(hyp) - i + 1))
        r = collections.Counter(ref[j:j + i] for j in range(len(ref) - i + 1))
        if not h or not r:
            continue
        m = sum((h & r).values()); P += m / sum(h.values()); R += m / sum(r.values()); k += 1
    if not k:
        return 0.0
    P /= k; R /= k
    return 0.0 if P + R == 0 else 100 * (1 + beta ** 2) * P * R / (beta ** 2 * P + R)

BR = '[]()⸢⸣〈〉{}⏎'
def brackets_ok(de, ar):
    return all(de.count(c) == (ar or '').count(c) for c in BR)
def digits_ok(de, ar):
    a = re.findall(r'\d+', de); b = re.findall(r'\d+', (ar or '').translate(str.maketrans('٠١٢٣٤٥٦٧٨٩', '0123456789')))
    return sorted(a) == sorted(b)
def latin_leak(ar):
    return bool(re.search(r'[A-Za-zÄÖÜäöüß]{3,}', re.sub(r'\$[^$]*\$|‹[^›]*›', '', ar or '')))

G = load_glossary()
def term_score(de, ar):
    hits = glossary_hits(de, G)
    if not hits:
        return None
    a = norm(ar)
    ok = sum(1 for d, t in hits if norm(t.replace('الـ', '').strip('()«» ')) in a or norm(t).split()[-1] in a)
    return ok, len(hits)

def evaluate(path):
    rows = [json.loads(l) for l in open(path, encoding='utf-8')]
    out = {'file': path, 'n': len(rows)}
    sc = [chrf(r['ar'], r['claude_ar']) for r in rows]
    out['chrF_vs_claude'] = round(sum(sc) / len(sc), 1)
    ts = [term_score(r['de'], r['ar']) for r in rows]; ts = [t for t in ts if t]
    out['glossary_terms_correct_%'] = round(100 * sum(a for a, b in ts) / sum(b for a, b in ts), 1)
    out['brackets_kept_%'] = round(100 * sum(brackets_ok(r['de'], r['ar']) for r in rows) / len(rows), 1)
    out['numbers_kept_%'] = round(100 * sum(digits_ok(r['de'], r['ar']) for r in rows) / len(rows), 1)
    out['latin_leak_%'] = round(100 * sum(latin_leak(r['ar']) for r in rows) / len(rows), 1)
    out['empty_or_dropped_%'] = round(100 * sum(len(r['ar'] or '') < 0.3 * len(r['claude_ar']) for r in rows) / len(rows), 1)
    cats = collections.defaultdict(list)
    for r, s in zip(rows, sc):
        for c in r['cats']:
            cats[c].append(s)
    out['chrF_by_category'] = {c: round(sum(v) / len(v), 1) for c, v in sorted(cats.items())}
    # reference self-check: Claude vs itself is 100 by construction
    return out

if __name__ == '__main__':
    for p in sys.argv[1:]:
        print(json.dumps(evaluate(p), ensure_ascii=False, indent=1))
