#!/usr/bin/env python3
"""يبني deep.json للتطبيق: التحليل الحالي الواحد لكل كلمة مدروسة (current.md فقط — بلا الجلسات ولا التاريخ).
يُشغَّل بعد إغلاق أي جلسة، ثم tools/datav.py ورفع __BUILD."""
import json, os, re
H = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); A = os.path.join(H, 'analysis')
WL = {u['uid']: u for u in json.load(open(os.path.join(A, 'worklist.json')))['units']}
import gzip
_d = open(os.path.join(H, 'words.json'), 'rb').read(); _d = gzip.decompress(_d) if _d[:2] == b'\x1f\x8b' else _d
_W = json.loads(_d); _W = _W if isinstance(_W, list) else _W.get('w', _W); BYW = {x['i']: x for x in _W}
out = {'v': 1, 'units': {}, 'map': {}}
def mean_of(u, uid):
    def first(x): return re.split(r'[؛;]', (x.get('a') or x.get('e') or ''))[0].strip()
    m = first(BYW.get(u['main'], {}))
    mw = BYW.get(u['main'], {})
    if uid.startswith('r') and mw.get('t') and mw.get('t') != u['t'] and uid[1:] in BYW: m = ''   # العضو الأشهر اسم علم بلفظ آخر (حورس) → معنى الجذر
    if (not m or m.startswith('[')) and uid[1:] in BYW: m = first(BYW[uid[1:]]).strip('[] ')
    return m.strip('[] ')
for uid in sorted(os.listdir(os.path.join(A, 'records'))):
    p = os.path.join(A, 'records', uid, 'current.md')
    if not os.path.exists(p) or uid not in WL: continue
    md = open(p, encoding='utf-8').read()
    md = re.sub(r'^> آخر تحديث:.*\n+', '', md, flags=re.M)          # تفاصيل داخلية
    log = json.load(open(os.path.join(A, 'records', uid, 'log.json'))) if os.path.exists(os.path.join(A, 'records', uid, 'log.json')) else {'sessions': []}
    u = WL[uid]
    m = re.search(r'<!-- عرض -->(.*?)<!-- /عرض -->', md, flags=re.S)
    reader = m.group(1).strip() if m else ''
    detail = (md[:m.start()] + md[m.end():]) if m else md
    detail = re.sub(r'^# .*\n', '', detail, count=1, flags=re.M)
    out['units'][uid] = {'t': u['t'], 'h': u['h'], 'updated': (log['sessions'][-1]['date'] if log['sessions'] else ''), 'n': len(log['sessions']), 'reader': reader, 'md': detail, 'main': u['main'], 'mean': (re.search(r'<!-- عنوان: (.*?) -->', md).group(1).strip() if re.search(r'<!-- عنوان: (.*?) -->', md) else mean_of(u, uid))}
    for m in u['members']: out['map'][m] = uid
# مداخل شواهدها لوحدة أخرى: فعل ḫpr مسجل بعنوان «ḫpr (m-sꜣ)»
for _i,_u in {'858535':'r873698'}.items():
    if _u in out['units']: out['map'][_i]=_u
# الشبكة: الأنماط والروابط (تُولَّد تلقائيًا من analysis/knowledge)
KN = os.path.join(A, 'knowledge'); GR = {'doc': 'موثّق', 'text': 'تدعمه الشواهد', 'form': 'تدعمه الصيغة', 'inf+': 'استنتاج قوي', 'inf': 'استنتاج محتمل', 'hyp': 'فرضية', 'hyp-': 'فرضية ضعيفة', 'open': 'غير محسوم', 'rej': 'مرفوضة', 'untested': 'لم يُختبر', 'mixed': 'أدلة مختلطة'}
PD = json.load(open(os.path.join(KN, 'patterns.json'))); LD = json.load(open(os.path.join(KN, 'links.json')))['links']
def wref(x): w = WL.get(x, {}); return {'t': w.get('t', x), 'h': w.get('h') or '', 'main': w.get('main'), 'deep': x in out['units']}
out['words'] = {}; out['patterns'] = []
for pt in PD['patterns']:
    us = []
    for e in pt.get('evidence', []) + pt.get('counter', []):
        if e['uid'] not in us: us.append(e['uid'])
    cs = {e['uid'] for e in pt.get('counter', [])}
    out['patterns'].append({'id': pt['id'], 'text': pt['text'], 'g': GR.get(pt['status'], pt['status']), 'group': pt.get('group', ''), 'u': [x for x in us if x not in cs], 'c': sorted(cs)})
    for x in us: out['words'].setdefault(x, wref(x))
out['groups'] = PD.get('groups', [])
for uid in out['units']:
    lk = []
    for l in LD:
        if uid in (l['a'], l['b']):
            o = l['b'] if l['a'] == uid else l['a']; out['words'].setdefault(o, wref(o)); lk.append({'o': o, 'n': l['note'], 'g': GR.get(l['status'], l['status'])})
    out['units'][uid]['net'] = {'p': [pt['id'] for pt in out['patterns'] if uid in pt['u'] or uid in pt['c']], 'l': lk}
json.dump(out, open(os.path.join(H, 'deep.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(out['units']), 'وحدة،', len(out['map']), 'كلمة مربوطة')
