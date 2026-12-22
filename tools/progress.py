#!/usr/bin/env python3
"""جدول التقدم: عدد الوحدات حسب الفئة والحالة، وما التالي للتحليل.
الاستعمال: python3 tools/progress.py [عدد التالي] | --set UID STATUS [ملاحظة]"""
import json, os, sys, collections, datetime
H = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'analysis')
W = json.load(open(os.path.join(H, 'worklist.json')))['units']
SP = os.path.join(H, 'status.json'); ST = json.load(open(SP))
STAT = {'todo': 'لم يبدأ', 'wip': 'قيد التحليل', 'done': 'مكتمل', 'review': 'يحتاج مراجعة'}
TIER = {'A': 'أ غنية', 'B': 'ب متوسطة', 'C': 'ج فقيرة', 'D': 'د أسماء'}
if len(sys.argv) > 1 and sys.argv[1] == '--set':
    uid, s = sys.argv[2], sys.argv[3]; assert s in STAT and any(u['uid'] == uid for u in W)
    ST['s'][uid] = {'st': s, 'at': datetime.date.today().isoformat(), 'note': ' '.join(sys.argv[4:])}
    if s in ('wip', 'done'): ST['s'][uid]['record'] = 'records/%s.md' % uid
    json.dump(ST, open(SP, 'w'), ensure_ascii=False, indent=1); print(uid, '→', STAT[s]); sys.exit()
st = lambda u: ST['s'].get(u['uid'], {}).get('st', 'todo')
c = collections.Counter((u['tier'], st(u)) for u in W)
print('الفئة'.ljust(12), *[STAT[k].ljust(12) for k in STAT])
for t in 'ABCD': print(TIER[t].ljust(12), *[str(c[(t, k)]).ljust(12) for k in STAT])
n = int(sys.argv[1]) if len(sys.argv) > 1 else 10
print('\nالتالي:')
for u in [u for u in W if st(u) in ('wip', 'todo', 'review')][:n]:
    print(u['rank'], u['uid'], u['t'], u['h'], '| كلمات', u['nMem'], '| معانٍ', u['nSense'], '| شواهد', u['att'], '|', STAT[st(u)])
