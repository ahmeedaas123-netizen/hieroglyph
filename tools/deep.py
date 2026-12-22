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
json.dump(out, open(os.path.join(H, 'deep.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(out['units']), 'وحدة،', len(out['map']), 'كلمة مربوطة')
