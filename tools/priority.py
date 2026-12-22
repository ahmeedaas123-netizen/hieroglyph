#!/usr/bin/env python3
"""ترتيب أولوية التفكير (analysis/priority.json). يُعاد توليده متى تغيّرت الشبكة.
المنطق: (١) كلمات مرتبطة بما دُرس، لأن الاكتشاف بين الكلمات يأتي من دراسة المترابط متتابعًا؛
(٢) كلمات عليها تنبيه إعادة نظر أو تحليل قديم مختصر يختبر نمطًا مفتوحًا؛
(٣) بقية الفئة أ (كلمات المعنى) بغنى البيانات؛ ثم ب، ثم الألقاب والأدوات، ثم ج، ثم الأسماء."""
import json, os
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'analysis')
W = json.load(open(os.path.join(A, 'worklist.json')))['units']; BY = {u['uid']: u for u in W}
ST = json.load(open(os.path.join(A, 'status.json')))['s']
LK = json.load(open(os.path.join(A, 'knowledge', 'links.json')))['links']
RV = [r for r in json.load(open(os.path.join(A, 'knowledge', 'revisit.json')))['revisit'] if r['open']]
PT = json.load(open(os.path.join(A, 'knowledge', 'patterns.json')))['patterns']
studied = {u for u, s in ST.items() if s.get('st') in ('studied', 'wip', 'revisit') or os.path.exists(os.path.join(A, 'records', u, 'log.json'))}
out, seen = [], set()
def add(uid, group, why):
    if uid in seen or uid not in BY: return
    seen.add(uid); out.append({'uid': uid, 't': BY[uid]['t'], 'h': BY[uid]['h'], 'group': group, 'why': why})
# ١ مرتبطة بالمدروس (الروابط المؤكدة أولًا، ثم غير المختبرة)
for l in sorted(LK, key=lambda l: (l['status'] in ('untested',), -BY.get(l['b'] if l['a'] in studied else l['a'], {'att': 0})['att'])):
    for x, y in ((l['a'], l['b']), (l['b'], l['a'])):
        if x in studied and y not in studied: add(y, 'مرتبطة', 'رابط %s مع %s: %s' % (l['id'], BY[x]['t'], l['note']))
# ٢ تنبيهات إعادة النظر
for r in RV: add(r['uid'], 'إعادة نظر', r['reason'])
for p in PT:
    for u in p['to_test']:
        if u in BY and u not in studied: add(u, 'اختبار نمط', '%s: %s' % (p['id'], p['text']))
# ٣ البقية
def rest(f, group, why):
    for u in W:
        if f(u) and u['uid'] not in studied: add(u['uid'], group, why)
rest(lambda u: u['tier'] == 'A' and u['cat'] == 'word', 'أ كلمات', 'غنية بالبيانات')
rest(lambda u: u['tier'] == 'B' and u['cat'] == 'word', 'ب كلمات', 'متوسطة البيانات')
rest(lambda u: u['tier'] in 'AB' and u['cat'] in ('title', 'func'), 'ألقاب وأدوات', 'تحليلها لغوي/مركّب أكثر منه دلالي')
rest(lambda u: u['tier'] == 'C', 'ج', 'تحتاج بحثًا إضافيًا')
rest(lambda u: u['tier'] == 'D', 'أسماء', 'أسماء أعلام')
for n, x in enumerate(out, 1): x['p'] = n
json.dump({'n': len(out), 'order': out}, open(os.path.join(A, 'priority.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(out))
for x in out[:30]: print(x['p'], x['uid'], x['t'], x['h'], '|', x['group'], '|', x['why'][:90])
