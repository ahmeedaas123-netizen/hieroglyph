#!/usr/bin/env python3
"""جدول التقدم: عدد الوحدات حسب الفئة والحالة، وما التالي للتحليل.
الاستعمال: python3 tools/progress.py [عدد التالي] | --set UID STATUS [ملاحظة]"""
import json, os, sys, collections, datetime
H = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'analysis')
W = json.load(open(os.path.join(H, 'worklist.json')))['units']
SP = os.path.join(H, 'status.json'); ST = json.load(open(SP))
STAT = {'todo': 'لم يبدأ', 'wip': 'قيد الجلسة', 'studied': 'مدروس', 'revisit': 'ينتظر إعادة نظر', 'review': 'تحليل قديم/يحتاج مراجعة'}
TIER = {'A': 'أ غنية', 'B': 'ب متوسطة', 'C': 'ج فقيرة', 'D': 'د أسماء'}
if len(sys.argv) > 1 and sys.argv[1] == '--set':
    uid, s = sys.argv[2], sys.argv[3]; assert s in STAT and any(u['uid'] == uid for u in W)
    ST['s'][uid] = {'st': s, 'at': datetime.date.today().isoformat(), 'note': ' '.join(sys.argv[4:])}
    if s in ('wip', 'studied'): ST['s'][uid]['record'] = 'records/%s/current.md' % uid
    json.dump(ST, open(SP, 'w'), ensure_ascii=False, indent=1); print(uid, '→', STAT[s]); sys.exit()
st = lambda u: ST['s'].get(u['uid'], {}).get('st', 'todo')
c = collections.Counter((u['tier'], st(u)) for u in W)
print('الفئة'.ljust(12), *[STAT[k].ljust(12) for k in STAT])
for t in 'ABCD': print(TIER[t].ljust(12), *[str(c[(t, k)]).ljust(12) for k in STAT])
n = int(sys.argv[1]) if len(sys.argv) > 1 else 10
sd = [(u, s) for u, s in ST['s'].items() if s.get('st') in ('studied', 'wip', 'revisit')]
if sd:
    print('\nمدروسة:')
    for uid, s in sd: print(' ', uid, next(u['t'] for u in W if u['uid'] == uid), '| جلسات', s.get('sessions', 0), '| آخر', s.get('last', s.get('at')), '|', STAT[s['st']])
PR = os.path.join(H, 'priority.json')
print('\nالتالي في الأولوية:')
if os.path.exists(PR):
    for x in [x for x in json.load(open(PR))['order'] if ST['s'].get(x['uid'], {}).get('st') not in ('studied',)][:n]:
        print(' ', x['p'], x['uid'], x['t'], x['h'], '|', x['group'], '|', x['why'][:80])
