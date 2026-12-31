#!/usr/bin/env python3
"""يبني جدول عمل محلل فعل الكلمة (المرحلة الأولى) — بيانات فقط، بلا أي تحليل دلالي.

الوحدة: «لفظ» = جذر TLA مع كلماته، أو كلمة مستقلة ليست في أي جذر.
المخرجات:
  analysis/worklist.json  الجدول الكامل (يُعاد توليده؛ لا يُحرَّر يدويًا)
  analysis/worklist.csv   نسخة للعرض
الحالة تُحفظ منفصلة في analysis/status.json ولا يمسّها إعادة التوليد.
لا يعدّل أي ملف من بيانات القاموس.
"""
import json, gzip, re, math, csv, os, collections, datetime

H = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
def P(*a): return os.path.join(H, *a)
def L(p):
    d = open(P(p), 'rb').read()
    if d[:2] == b'\x1f\x8b': d = gzip.decompress(d)
    return json.loads(d)

W = L('words.json'); W = W if isinstance(W, list) else W.get('w', W)
BY = {str(x['i']): x for x in W}
ATT = L('att/lemmas.json')
R = L('rel.json')
KIDS = collections.defaultdict(list); ROOTOF = collections.defaultdict(list)
for a, b in R['root']:
    KIDS[a].append(b); ROOTOF[b].append(a)

# ---- النص الصوتي (نفس قواعد analyzer.js) ----
CONS = 'ꜣjꜥwbpfmnrhḥḫẖzsšqkgtṯdḏy'
def norm(t):
    import unicodedata
    s = unicodedata.normalize('NFC', str(t or '')).lower()
    for a in ['i̯', 'ı̯', 'ı', 'ꞽ', 'ỉ']: s = s.replace(a, 'j')
    return s.replace('i', 'j')
def skel(t): return ''.join(c for c in norm(t) if c in CONS)
def elems(t):
    t = re.sub(r'\(.*?\)|\[.*?\]|⸢|⸣|〈|〉', ' ', str(t or ''))
    return [e for e in (skel(x.split('.')[0]) for x in re.split(r'[\s\-=]+', t) if x) if e]
def base_of(t):
    e = elems(t); return e[0] if e else ''

# ---- الكتابات: من قائمة القاموس + كتابات النصوص (AED) + كتابات أخرى مربوطة بالمدخل ----
LX = L('lem_new.json')
SPELL = collections.defaultdict(dict)   # lemma -> {gardiner: occurrences}
def addsp(lm, g, k=0):
    if not lm or not g: return
    g = re.sub(r'^AA(?=\d)', 'Aa', g); d = SPELL[str(lm)]; d[g] = d.get(g, 0) + (k or 0)
for key in ['a', 'o', 'q', 'w', 't', 'xf', 'xf2']:
    for x in LX.get(key, []) or []:
        if isinstance(x, dict): addsp(x.get('lm'), x.get('g'), x.get('k') or 0)
for x in W:
    if x.get('g'): addsp(x['i'], x['g'], 0)

# ---- المصادر ----
def wb_sources(w):
    """اختصارات المراجع من خانة المصدر الببليوغرافي (Wb، Meeks، MedWb…)."""
    out = []
    for part in re.split(r';', str(w or '')):
        part = re.sub(r'^\s*(vgl\.|cf\.|s\.)\s*', '', part.strip())
        m = re.match(r"([A-Za-zÄÖÜäöü][A-Za-zÄÖÜäöü\-\.]*(?:\s(?:AL|Mythe|II|IV|III|I))?)", part)
        if m:
            k = m.group(1).rstrip('.,')
            if k and k not in out and k not in ('Anm', 'vgl', 'cf', 's', 'Anm.', 'u', 'a'): out.append(k)
    return out
LINKED = collections.defaultdict(set)   # lemma -> set(source label)
SRCLAB = {'aaew_new.json': 'AAEW', 'usr_new.json': 'إضافات', 'lem_new.json': 'AED (كتابات)', 'tla_new.json': 'TLA (إضافات)'}
for f, lab in SRCLAB.items():
    try: d = L(f)
    except Exception: continue
    for x in (d.get('w') if isinstance(d, dict) else d) or []:
        if isinstance(x, dict) and x.get('lm'): LINKED[str(x['lm'])].add(lab)
# مطابقة بالنطق مع قواميس أخرى (تقريبية — تُذكر كذلك)
MDC = {'A': 'ꜣ', 'a': 'ꜥ', 'H': 'ḥ', 'x': 'ḫ', 'X': 'ẖ', 'S': 'š', 'T': 'ṯ', 'D': 'ḏ', 'i': 'j', 'z': 's', 'q': 'q', 'y': 'j'}
def mdc2u(s): return ''.join(MDC.get(c, c) for c in str(s or ''))
SK2LEM = collections.defaultdict(list)
for x in W:
    k = skel(x.get('t'));
    if k: SK2LEM[k].append(str(x['i']))
OTHER = [('ext_new.json', 'Dickson/Vygus (ext)', 't', False), ('kk_new.json', 'Wiktionary', 't', False), ('vega_new.json', 'Vega', 't', False),
         ('dk_new.json', 'Dickson', 't', False), ('vg_full.json', 'Vygus', 'tl', True), ('ml_new.json', 'Vygus (ml)', 't', True), ('app_new.json', 'تطبيق أندرويد', None, False)]
for f, lab, fld, isMdc in OTHER:
    if not fld: continue
    try: d = L(f)
    except Exception: continue
    for x in (d.get('w') if isinstance(d, dict) else d) or []:
        if not isinstance(x, dict): continue
        t = x.get(fld) or x.get('t')
        k = skel(mdc2u(t) if isMdc else t)
        cand = SK2LEM.get(k, [])
        if len(k) >= 3 and 0 < len(cand) <= 3:   # مطابقة تقريبية فقط حين يكون النطق مميِّزًا
            for lm in cand: LINKED[lm].add(lab + ' ~')

# ---- كتابة احتياطية حين يخلو المدخل الأساسي من الكتابة ----
CD = (L('cd_new.json') or {}).get('m', {})
SI = L('signinfo.json'); UI = SI.get('ui', {})
def g2h(g):
    out = ''
    for c in re.split(r'[-:*&\s()]+', str(g or '')):
        c = re.sub(r'^AA(?=\d)', 'Aa', c)
        if c in UI:
            try: out += chr(int(UI[c], 16))
            except Exception: pass
    return out
def spelling(mem):
    srt = sorted(mem, key=lambda x: -ATT.get(x['i'], 0))
    for x in srt:
        if x.get('g') or x.get('h'): return (x.get('h') or g2h(x.get('g'))), x.get('g') or '', 'القائمة الأساسية'
    for x in srt:
        if CD.get(x['i']): return g2h(CD[x['i']]), CD[x['i']], 'رموز مشتقة (cd)'
    for x in srt:
        sp = SPELL.get(x['i'])
        if sp:
            g = max(sp.items(), key=lambda kv: kv[1])[0]; return g2h(g), g, 'كتابة من النصوص (AED)'
    return '', '', ''

# ---- بناء الوحدات ----
in_root = set()
units = []
def senses(x):
    s = str(x.get('a') or x.get('e') or x.get('d') or '')
    return [p.strip() for p in re.split(r'[؛;]', s) if p.strip() and not re.match(r'^\[?\s*(اسم|فعل|غير واضح|substantiv|verb|unklar)\s*\]?$', p.strip(), re.I)]
def mkunit(uid, kind, members, rootid=None):
    mem = [BY[m] for m in members if m in BY]
    if not mem: return None
    main = max(mem, key=lambda x: (ATT.get(x['i'], 0), x.get('y') == 'verb', bool(x.get('g'))))
    if kind == 'root':
        rt = BY.get(rootid); t = rt.get('t') if rt else main.get('t')
    else: t = main.get('t')
    allsen = []
    for x in mem:
        for s in senses(x):
            if s not in allsen: allsen.append(s)
    langs = sorted({l for x in mem for l, f in (('ar', 'a'), ('en', 'e'), ('de', 'd')) if x.get(f)})
    att = sum(ATT.get(x['i'], 0) for x in mem)
    sp = {}
    for x in mem:
        for g, k in SPELL.get(x['i'], {}).items(): sp[g] = sp.get(g, 0) + k
    bib = [];
    for x in mem:
        for s in wb_sources(x.get('w')):
            if s not in bib: bib.append(s)
    linked = sorted({s for x in mem for s in LINKED.get(x['i'], set())})
    ys = collections.Counter(x.get('y') for x in mem)
    names_only = all(x.get('y') == 'entity_name' for x in mem)
    func_main = main.get('y') in ('preposition', 'particle', 'pronoun', 'adverb', 'interjection', 'numeral')
    titles_only = all(x.get('y') in ('epitheton_title', 'entity_name') for x in mem) and not names_only
    SPX = spelling(mem)
    return {
        'uid': uid, 'kind': kind, 't': t, 'base': base_of(t), 'main': main['i'], 'h': SPX[0], 'g': SPX[1], 'hSrc': SPX[2],
        'members': [x['i'] for x in mem], 'nMem': len(mem), 'pos': dict(ys),
        'nSense': len(allsen), 'langs': langs, 'att': att, 'attMain': ATT.get(main['i'], 0), 'att0': sum(1 for x in mem if not ATT.get(x['i'])),
        'nSpell': len(sp), 'spTop': sorted(sp.items(), key=lambda kv: -kv[1])[:5],
        'bib': bib, 'linked': linked, 'cat': 'name' if names_only else 'func' if func_main else 'title' if titles_only else 'word'
    }

for rt, ks in KIDS.items():
    mem = [rt] + [k for k in ks if k != rt]
    in_root.update(mem)
    u = mkunit('r' + rt, 'root', mem, rt)
    if u: units.append(u)
for x in W:
    if x['i'] in in_root: continue
    u = mkunit('l' + x['i'], 'lemma', [x['i']])
    if u: units.append(u)

# ---- وحدات مفصولة يدويًا (analysis/splits.json): كلمات ضمّها الجذر في المصدر ولفظها مختلف ----
for _uid, _sp in json.load(open(P('analysis', 'splits.json'), encoding='utf-8')).items():
    u = mkunit(_uid, 'lemma', _sp['members'])
    if u:
        u.update({k: _sp[k] for k in ('t', 'main', 'h', 'g') if _sp.get(k)}); u['base'] = base_of(u['t']); units.append(u)

# ---- التسلسل الصوتي في كلمات أخرى (خارج كلمات الوحدة) ----
EL = [(x['i'], elems(x.get('t')), skel(x.get('t'))) for x in W]
byElem = collections.defaultdict(set);
for i, es, sk in EL:
    for j, e in enumerate(es):
        if len(es) > 1: byElem[e].add(i)
for u in units:
    b = u['base']; mem = set(u['members'])
    u['inCompound'] = len([i for i in byElem.get(b, ()) if i not in mem]) if b else 0
    if len(b) >= 3:
        u['inSeq'] = sum(1 for i, es, sk in EL if i not in mem and b in sk and not (len(es) == 1 and es[0] == b))
    else:
        u['inSeq'] = None   # لفظ من حرف أو حرفين: العدّ داخل التسلسل بلا معنى (يتكرر صدفة)

# ---- الترتيب ----
def score(u):
    return round(2 * math.log10(u['att'] + 1) + math.log2(u['nSense'] + 1) + 0.5 * math.log2(u['nSpell'] + 1) + 0.5 * math.log2(u['nMem'] + 1) + 0.3 * math.log2(len(u['bib']) + len(u['linked']) + 1), 3)
def tier(u):
    if u['cat'] == 'name': return 'D'
    if u['att'] >= 50 and u['nSense'] >= 2: return 'A'
    if u['att'] >= 5: return 'B'
    return 'C'
for u in units: u['score'] = score(u); u['tier'] = tier(u)
units.sort(key=lambda u: ('ABCD'.index(u['tier']), u['cat'] == 'func', -u['score'], -u['att']))
for n, u in enumerate(units, 1): u['rank'] = n

# ---- الحالة (ملف مستقل لا يُمسّ) ----
SP = P('analysis', 'status.json')
os.makedirs(P('analysis', 'records'), exist_ok=True)
st = json.load(open(SP)) if os.path.exists(SP) else {'v': 1, 's': {}}
if not st['s']:
    # تحليلات سابقة كُتبت قبل هذا المنهج: موجودة لكنها تحتاج مراجعة بالمنهج الجديد
    try:
        old = json.load(open(P('analyses.json')))
        base2uid = {}
        for u in units: base2uid.setdefault(u['base'], u['uid'])
        for k in old:
            uid = k if k.startswith('r') and k[1:].isdigit() else base2uid.get(k)
            if uid: st['s'][uid] = {'st': 'review', 'note': 'تحليل سابق مختصر (قبل المنهج المتعمق)', 'at': datetime.date.today().isoformat()}
    except Exception: pass
    json.dump(st, open(SP, 'w'), ensure_ascii=False, indent=1)
STAT = {'todo': 'لم يبدأ', 'wip': 'قيد التحليل', 'done': 'مكتمل', 'review': 'يحتاج مراجعة'}
for u in units:
    s = st['s'].get(u['uid']); u['status'] = s['st'] if s else 'todo'

json.dump({'v': 1, 'built': datetime.date.today().isoformat(), 'n': len(units), 'units': units}, open(P('analysis', 'worklist.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
TIER = {'A': 'أ غنية بالبيانات', 'B': 'ب متوسطة', 'C': 'ج فقيرة (تحتاج بحثًا إضافيًا)', 'D': 'د أسماء أعلام'}
with open(P('analysis', 'worklist.csv'), 'w', newline='', encoding='utf-8-sig') as f:
    w = csv.writer(f)
    w.writerow(['الترتيب', 'الفئة', 'المعرّف', 'اللفظ', 'الكتابة', 'رموز Gardiner', 'نوع الوحدة', 'عدد الكلمات', 'عدد المعاني', 'لغات الترجمة', 'الشواهد النصية', 'كلمات بلا شواهد',
                'في كلمات مركبة أخرى', 'داخل تسلسل كلمات أخرى', 'تنوع الكتابات', 'المراجع', 'قواميس أخرى (~ مطابقة بالنطق)', 'الحالة'])
    for u in units:
        w.writerow([u['rank'], TIER[u['tier']], u['uid'], u['t'], u['h'], u['g'], 'جذر' if u['kind'] == 'root' else 'كلمة', u['nMem'], u['nSense'], ' '.join(u['langs']), u['att'], u['att0'],
                    u['inCompound'], '' if u['inSeq'] is None else u['inSeq'], u['nSpell'], '، '.join(u['bib']), '، '.join(u['linked']), STAT.get(u['status'], u['status'])])
c = collections.Counter(u['tier'] for u in units); s = collections.Counter(u['status'] for u in units)
print(len(units), dict(c), dict(s))
