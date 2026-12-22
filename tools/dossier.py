#!/usr/bin/env python3
"""ملف بيانات الكلمة (dossier): يجمع كل ما يلزم للتحليل المتعمق من بيانات القاموس — بلا أي تفسير.
الاستعمال: python3 tools/dossier.py <uid> [--max-ctx 5]
المخرج: analysis/records/<uid>/dossier.md (داخلي، يُعاد توليده؛ لا يُعرض للمستخدم)"""
import json, gzip, re, os, sys, collections
H = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
A = os.path.join(H, 'analysis')
def L(p):
    d = open(os.path.join(H, p), 'rb').read()
    if d[:2] == b'\x1f\x8b': d = gzip.decompress(d)
    return json.loads(d)
uid = sys.argv[1]; MAXC = int(sys.argv[sys.argv.index('--max-ctx') + 1]) if '--max-ctx' in sys.argv else 5
WL = {u['uid']: u for u in json.load(open(os.path.join(A, 'worklist.json')))['units']}
U = WL[uid]
W = L('words.json'); W = W if isinstance(W, list) else W.get('w', W)
BY = {x['i']: x for x in W}; ATT = L('att/lemmas.json'); TX = L('att/texts.json')
SI = L('signinfo.json'); SA = SI.get('sa', {}); AR = SI.get('ar', {})
LX = L('lem_new.json'); mem = U['members']; MS = set(mem)
SP = collections.defaultdict(list)
for k in ['a', 'o', 'q', 'w', 'xf', 'xf2']:
    for x in LX.get(k, []) or []:
        if isinstance(x, dict) and x.get('lm') in MS: SP[x['lm']].append((re.sub(r'^AA(?=\d)', 'Aa', x.get('g') or ''), x.get('k') or 0))
TC, IX = {}, {}
def rows(f):
    if f not in TC: TC[f] = L('att/t/%03d.json' % f)
    return TC[f]
def sents(lm):
    k = int(lm) % 64
    if k not in IX: IX[k] = L('att/i/%02d.json' % k)
    return [(s, p, rows(s // 800)[s % 800]) for s, p in IX[k].get(lm, [])]
def yr(r):
    try: d = TX[r[3]][1]
    except Exception: return None
    m = re.findall(r'(\d+)', d or '')
    return (-int(m[0]) if 'ق.م' in d else int(m[0])) if m else None
def src(r):
    try: return TX[r[3]][0][:45] + ' ' + TX[r[3]][1]
    except Exception: return ''
CONS = 'ꜣjꜥwbpfmnrhḥḫẖzsšqkgtṯdḏy'
def norm(t):
    s = str(t or '').lower()
    for a in ['i̯', 'ı̯', 'ı', 'ꞽ', 'ỉ']: s = s.replace(a, 'j')
    return s.replace('i', 'j')
def skel(t): return ''.join(c for c in norm(t) if c in CONS)
def elems(t):
    t = re.sub(r'\(.*?\)|\[.*?\]|⸢|⸣|〈|〉', ' ', str(t or ''))
    return [e for e in (skel(x.split('.')[0]) for x in re.split(r'[\s\-=]+', t) if x) if e]
def gl(x, n=90): return ' / '.join(v for v in [x.get('e'), x.get('d'), x.get('a')] if v)[:n * 3]
def codes(g): return [c for c in re.split(r'[-:*&\s()]+', g or '') if c]
def sdesc(c):
    d = SA.get(c, {}).get('d', ''); return (AR.get(d) or d)
O = []; P = O.append
P('# ملف بيانات: %s %s (%s) — للتحليل الداخلي، بلا تفسير\n' % (U['t'], U['h'], uid))
P('كلمات %d · معانٍ %d · شواهد %d · كتابات %d · في مركّبات %d · فئة %s · %s' % (U['nMem'], U['nSense'], U['att'], U['nSpell'], U['inCompound'], U['tier'], U['cat']))
if U['kind'] == 'root' and uid[1:] in BY: P('اقتراح TLA للجذر: ' + gl(BY[uid[1:]]))
# ١ الكلمات
P('\n## ١. كلمات الوحدة')
P('| id | النطق | النوع | شواهد | أقدم–أحدث | المعنى (en / de / ar) | المرجع | أشهر كتابات (عدد) |\n|---|---|---|---|---|---|---|---|')
SENT = {}
for i in sorted(mem, key=lambda i: -ATT.get(i, 0)):
    x = BY[i]; S = sents(i) if ATT.get(i) else []; SENT[i] = S
    ys = [y for y in (yr(r) for _, _, r in S) if y is not None]
    span = '%s – %s' % (min(ys), max(ys)) if ys else '—'
    sp = ', '.join('%s(%d)' % (g, k) for g, k in sorted(SP.get(i, []), key=lambda z: -z[1])[:3]) or (x.get('g') or '')
    P('| %s | %s | %s | %d | %s | %s | %s | %s |' % (i, x.get('t'), x.get('y') or '', ATT.get(i, 0), span, gl(x).replace('|', '/'), (x.get('w') or '')[:50], sp))
# ٢ التراكيب
P('\n## ٢. تراكيب الكلمات ذات الشواهد (الكلمة التالية في النص المصري)')
for i in sorted(mem, key=lambda i: -ATT.get(i, 0)):
    S = SENT.get(i) or []
    if len(S) < 8: continue
    nx = collections.Counter(); pr = collections.defaultdict(collections.Counter); ex = {}
    for s, p, r in S:
        tk = [t for t in str(r[1]).split(' ')[p + 1:] if t and not t.startswith('=')]
        if not tk: continue
        nx[tk[0]] += 1
        if tk[0] in ('m', 'ḥr', 'n', 'r', 'mj', 'ḫr', 'ḫft', 'ḥnꜥ') and len(tk) > 1:
            pr[tk[0]][tk[1]] += 1; ex.setdefault((tk[0], tk[1]), (r[2], src(r)))
    P('\n**%s %s** (%d جملة) — التالي: %s' % (i, BY[i].get('t'), len(S), ', '.join('%s×%d' % kv for kv in nx.most_common(12))))
    for prep, c in sorted(pr.items(), key=lambda kv: -sum(kv[1].values())):
        if sum(c.values()) < 3: continue
        P('- %s + (%d): %s' % (prep, sum(c.values()), '; '.join('%s×%d «%s»' % (o, n, (ex[(prep, o)][0] or '')[:70]) for o, n in c.most_common(8))))
# ٣ شواهد
P('\n## ٣. عيّنة شواهد لكل كلمة (الأقدم أولًا)')
for i in sorted(mem, key=lambda i: -ATT.get(i, 0)):
    S = SENT.get(i) or []
    if not S: continue
    S2 = sorted(S, key=lambda z: (yr(z[2]) if yr(z[2]) is not None else 9999))
    pick = S2[:MAXC // 2 + 1] + S2[len(S2) // 2: len(S2) // 2 + (MAXC - MAXC // 2 - 1)]
    P('\n**%s %s — %s**' % (i, BY[i].get('t'), gl(BY[i], 40)))
    for s, p, r in pick: P('- %s | %s | %s' % (str(r[1])[:90], (r[2] or '')[:140], src(r)))
# ٤ مركّبات
base = U['base']
comp = []; homo = []; sameroot = []
for x in W:
    if x['i'] in MS: continue
    es = elems(x.get('t'))
    if base and base in es and len(es) > 1: comp.append(x)
    elif base and len(es) == 1 and es[0] == base: homo.append(x)
P('\n## ٤. مركّبات يظهر فيها اللفظ عنصرًا (%d؛ منها أسماء أعلام %d)' % (len(comp), sum(1 for x in comp if x.get('y') == 'entity_name')))
for x in sorted([x for x in comp if x.get('y') != 'entity_name'], key=lambda x: -ATT.get(x['i'], 0))[:60]:
    P('- %s %s (%s، %d) — %s' % (x['i'], x.get('t'), x.get('y'), ATT.get(x['i'], 0), gl(x, 50)))
# ٥ متجانسات
P('\n## ٥. متجانسات صوتيًا خارج الوحدة (نفس اللفظ: %d)' % len(homo))
others = [u for u in WL.values() if u['base'] == base and u['uid'] != uid and u['kind'] == 'root']
if others: P('جذور TLA أخرى بنفس اللفظ: ' + '; '.join('%s %s (كلمات %d، شواهد %d): %s' % (u['uid'], u['t'], u['nMem'], u['att'], gl(BY[u['main']], 30)) for u in others))
for x in sorted(homo, key=lambda x: -ATT.get(x['i'], 0))[:40]:
    P('- %s %s (%s، %d، %s) — %s' % (x['i'], x.get('t'), x.get('y'), ATT.get(x['i'], 0), x.get('g') or '', gl(x, 50)))
# ٦ العلامات
P('\n## ٦. العلامات')
tot = collections.Counter(); alone = 0; total = 0
for i in mem:
    for g, k in SP.get(i, []):
        cs = codes(g); total += k
        for c in set(cs): tot[c] += k
        if len(cs) == 1: alone += k
P('ورود الكتابات في النصوص (موزون): %d؛ بعلامة واحدة فقط: %d' % (total, alone))
for c, k in tot.most_common(15):
    f = ', '.join('%s:%s' % (z.get('k'), '/'.join(z.get('t') or [])) for z in SA.get(c, {}).get('f', [])[:3])
    P('- %s %s — في %d ورود (%.0f%%) — %s' % (c, sdesc(c), k, 100 * k / max(total, 1), f))
P('\nالمخصص الأخير لكل كلمة (من أشهر كتاباتها):')
for i in sorted(mem, key=lambda i: -ATT.get(i, 0)):
    sp = sorted(SP.get(i, []), key=lambda z: -z[1]); g = sp[0][0] if sp else (BY[i].get('g') or '')
    if g: cs = codes(g); P('- %s %s: %s → آخر علامة %s (%s)' % (i, BY[i].get('t'), g, cs[-1], sdesc(cs[-1])))
withmain = [x for x in W if U['g'] and codes(U['g']) and codes(U['g'])[0] in codes(x.get('g'))]
if withmain:
    c0 = codes(U['g'])[0]
    P('\nالعلامة الأولى %s في القائمة الأساسية: %d كلمة؛ داخل الوحدة %d؛ أمثلة خارجها: %s' % (c0, len(withmain), sum(1 for x in withmain if x['i'] in MS), '; '.join('%s «%s»' % (x.get('t'), gl(x, 15)) for x in [x for x in withmain if x['i'] not in MS][:10])))
# ٧ المعرفة المترابطة
P('\n## ٧. ما تعرفه الشبكة عن هذه الكلمة')
import subprocess
P(subprocess.run([sys.executable, os.path.join(H, 'tools', 'think.py'), 'context', uid], capture_output=True, text=True).stdout)
os.makedirs(os.path.join(A, 'records', uid), exist_ok=True)
fp = os.path.join(A, 'records', uid, 'dossier.md'); open(fp, 'w').write('\n'.join(O)); print(fp, len(O), 'سطر')
