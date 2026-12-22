#!/usr/bin/env python3
"""جلسات التفكير المتكرر وشبكة المعرفة — محلل فعل الكلمة.

لكل كلمة: analysis/records/<uid>/
  current.md        التحليل الحالي الواحد (يتطور)
  sessions/*.md     الجلسات بتواريخها (لا تُعدَّل بعد حفظها)
  hypotheses.json   الفرضيات وتاريخ درجاتها
  questions.json    الأسئلة المفتوحة والمغلقة
  log.json          فهرس الجلسات: ماذا تغيّر في كل جلسة
الشبكة: analysis/knowledge/{patterns,links,revisit}.json

الأوامر:
  context <uid>                       كل ما نعرفه عن الكلمة + ما يمسّها من كلمات أخرى
  start <uid>                         يفتح جلسة جديدة (حالة: قيد الجلسة) ويجهّز ملفها
  close <uid> <session> "ملخص" [--no-change]   يغلق الجلسة ويحدّث الحالة والفهرس
  hyp <uid> <Hid> <grade> "السبب" [--session S] [--text "نص جديد/فرضية جديدة"] [--era new|old]
  q <uid> add "سؤال" | q <uid> close <Qid> "الجواب" [--session S]
  pattern <Pid> evidence|counter <uid> "ملاحظة" [--era new|old] [--status G]
  pattern new "نص" <grade> <uid> "ملاحظة"
  link <uidA> <uidB> <type> <grade> "ملاحظة"
  flag <uid> "سبب إعادة النظر" --from <uid>
  revisit [uid]                       تنبيهات إعادة النظر المفتوحة
الدرجات: doc موثّق، text تدعمه الشواهد، form تدعمه الصيغة، inf+ استنتاج قوي، inf استنتاج محتمل،
         hyp فرضية، hyp- فرضية ضعيفة، open غير محسوم، rej مرفوضة/سقطت
"""
import json, os, sys, datetime, re
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'analysis')
REC = os.path.join(ROOT, 'records'); KN = os.path.join(ROOT, 'knowledge')
G = {'doc': 'موثّق', 'text': 'تدعمه الشواهد', 'form': 'تدعمه الصيغة', 'inf+': 'استنتاج قوي', 'inf': 'استنتاج محتمل',
     'hyp': 'فرضية', 'hyp-': 'فرضية ضعيفة', 'open': 'غير محسوم', 'rej': 'مرفوضة/سقطت', 'untested': 'لم يُختبر', 'mixed': 'أدلة مختلطة'}
TODAY = datetime.date.today().isoformat()

def J(p, d=None):
    return json.load(open(p)) if os.path.exists(p) else d
def W(p, o):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    tmp = p + '.tmp'; json.dump(o, open(tmp, 'w'), ensure_ascii=False, indent=1); os.replace(tmp, p)
def rec(uid, f=''): return os.path.join(REC, uid, f)
_WL = None
def wl():
    global _WL
    if _WL is None: _WL = {u['uid']: u for u in json.load(open(os.path.join(ROOT, 'worklist.json')))['units']}
    return _WL
def name(uid):
    u = wl().get(uid); return (u['t'] + ' ' + (u['h'] or '')).strip() if u else uid
def status_set(uid, st, **kw):
    p = os.path.join(ROOT, 'status.json'); S = J(p, {'v': 1, 's': {}})
    cur = S['s'].get(uid, {}); cur.update({'st': st, 'at': TODAY}); cur.update(kw); S['s'][uid] = cur; W(p, S)

def ensure(uid):
    assert uid in wl(), 'وحدة غير موجودة في الجدول: ' + uid
    os.makedirs(rec(uid, 'sessions'), exist_ok=True)
    for f, d in [('hypotheses.json', {'uid': uid, 't': wl()[uid]['t'], 'hypotheses': []}), ('questions.json', {'uid': uid, 'questions': []}), ('log.json', {'uid': uid, 'sessions': []})]:
        if not os.path.exists(rec(uid, f)): W(rec(uid, f), d)

def context(uid):
    u = wl()[uid]; out = []
    out.append('=== %s  (%s) — %s' % (name(uid), uid, 'جذر' if u['kind'] == 'root' else 'كلمة'))
    out.append('بيانات: %d كلمة، %d معنى، %d شاهد، %d كتابة، في %d مركّب' % (u['nMem'], u['nSense'], u['att'], u['nSpell'], u['inCompound']))
    log = J(rec(uid, 'log.json'), {'sessions': []})['sessions']
    out.append('الجلسات: %d %s' % (len(log), ' | '.join('%s: %s' % (s['id'], s.get('summary', '')) for s in log)))
    if os.path.exists(rec(uid, 'current.md')): out.append('التحليل الحالي: analysis/records/%s/current.md' % uid)
    H = J(rec(uid, 'hypotheses.json'), {'hypotheses': []})['hypotheses']
    if H:
        out.append('\n— الفرضيات (آخر درجة ← تاريخها):')
        for h in H:
            hist = ' ← '.join('%s:%s' % (x['session'][-12:], G.get(x['grade'], x['grade'])) for x in h['history'])
            out.append('  %s [%s] %s%s\n      %s' % (h['id'], G.get(h['status'], h['status']), h['text'], ('  (بديل: %s)' % h['alt']) if h.get('alt') else '', hist))
    Q = [q for q in J(rec(uid, 'questions.json'), {'questions': []})['questions'] if q['status'] == 'open']
    if Q: out.append('\n— أسئلة مفتوحة:'); out += ['  %s %s' % (q['id'], q['q']) for q in Q]
    P = J(os.path.join(KN, 'patterns.json'), {'patterns': []})['patterns']
    rel = [p for p in P if any(e['uid'] == uid for e in p['evidence'] + p['counter']) or uid in p['to_test']]
    if rel:
        out.append('\n— أنماط تمسّ الكلمة:')
        for p in rel:
            role = 'دليل' if any(e['uid'] == uid for e in p['evidence']) else 'استثناء' if any(e['uid'] == uid for e in p['counter']) else 'للاختبار هنا'
            out.append('  %s [%s] %s — دور الكلمة: %s (أدلة %d، استثناءات %d)' % (p['id'], G.get(p['status'], p['status']), p['text'], role, len(p['evidence']), len(p['counter'])))
    Ls = [l for l in J(os.path.join(KN, 'links.json'), {'links': []})['links'] if uid in (l['a'], l['b'])]
    if Ls:
        out.append('\n— روابط بكلمات أخرى:')
        for l in Ls:
            o = l['b'] if l['a'] == uid else l['a']
            st = J(os.path.join(ROOT, 'status.json'), {'s': {}})['s'].get(o, {}).get('st', 'todo')
            out.append('  %s ↔ %s (%s) [%s، %s] %s — حالة الطرف الآخر: %s' % (l['id'], name(o), l['type'], G.get(l['status'], l['status']), 'أدلة قديمة' if l['era'] == 'old' else 'مختلطة' if l['era'] == 'mixed' else 'منهج جديد', l['note'], st))
    R = [r for r in J(os.path.join(KN, 'revisit.json'), {'revisit': []})['revisit'] if r['uid'] == uid and r['open']]
    if R: out.append('\n— تنبيهات إعادة نظر:'); out += ['  من %s (%s): %s' % (name(r['from']), r['date'], r['reason']) for r in R]
    print('\n'.join(out))

def start(uid):
    ensure(uid); log = J(rec(uid, 'log.json'))
    n = len(log['sessions']) + 1; sid = '%s-%d' % (TODAY, n); f = rec(uid, 'sessions/%s.md' % sid)
    if not os.path.exists(f):
        open(f, 'w').write('# جلسة %s — %s (%s)\n\n## ما كان معروفًا قبل الجلسة\n(انظر current.md والفرضيات في وقت فتح الجلسة)\n\n## سبب الجلسة\n\n## ما أعدت فحصه\n\n## اختبار الروابط القديمة (صمد / ضعف / سقط)\n\n## روابط جديدة (مع الدليل)\n\n## مقارنة بكلمات أخرى\n\n## تفسيرات بديلة\n\n## ما تغيّر في فهم النواة\n\n## أسئلة جديدة / أُغلقت\n\n## نتيجة الجلسة\n(اكتشاف جديد / لا جديد بعد البحث)\n' % (sid, name(uid), uid))
    status_set(uid, 'wip', session=sid); print('جلسة مفتوحة:', f); context(uid)

def close(uid, sid, summary, nochange=False, changed=None):
    log = J(rec(uid, 'log.json')); assert os.path.exists(rec(uid, 'sessions/%s.md' % sid)), 'ملف الجلسة غير موجود'
    log['sessions'] = [s for s in log['sessions'] if s['id'] != sid] + [{'id': sid, 'date': TODAY, 'kind': 'rethink', 'file': 'sessions/%s.md' % sid, 'summary': summary, 'result': 'no-change' if nochange else 'changed', 'changed': changed or []}]
    W(rec(uid, 'log.json'), log)
    status_set(uid, 'studied', sessions=len(log['sessions']), last=TODAY, record='records/%s/current.md' % uid)
    p = os.path.join(KN, 'revisit.json'); R = J(p, {'revisit': []})
    for r in R['revisit']:
        if r['uid'] == uid and r['open']: r['open'] = False; r['closed'] = sid
    W(p, R); print('أُغلقت الجلسة', sid, '—', summary)
    import subprocess; subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'propagate.py'), '--mark', uid], stdout=subprocess.DEVNULL)

def hyp(uid, hid, grade, why, session=None, text=None, era='new'):
    assert grade in G, 'درجة غير معروفة'
    ensure(uid); p = rec(uid, 'hypotheses.json'); D = J(p)
    h = next((x for x in D['hypotheses'] if x['id'] == hid), None)
    if not h:
        assert text, 'فرضية جديدة تحتاج --text'; h = {'id': hid, 'text': text, 'status': grade, 'alt': None, 'refs': [], 'history': []}; D['hypotheses'].append(h)
    elif text and text != h['text']: h.setdefault('old_texts', []).append(h['text']); h['text'] = text
    h['history'].append({'session': session or TODAY, 'grade': grade, 'why': why, 'evidence': era}); h['status'] = grade
    W(p, D); print(hid, '→', G[grade])

def q(uid, act, *a, session=None):
    ensure(uid); p = rec(uid, 'questions.json'); D = J(p)
    if act == 'add':
        qid = 'Q%d' % (len(D['questions']) + 1); D['questions'].append({'id': qid, 'q': a[0], 'status': 'open', 'opened': session or TODAY}); print('أُضيف', qid)
    else:
        x = next(x for x in D['questions'] if x['id'] == a[0]); x.update({'status': 'closed', 'answer': a[1], 'closed': session or TODAY}); print('أُغلق', a[0])
    W(p, D)

def pattern(args, era='new', status=None):
    p = os.path.join(KN, 'patterns.json'); D = J(p, {'patterns': []})
    if args[0] == 'new':
        pid = 'P%d' % (max([int(x['id'][1:]) for x in D['patterns']] + [int(m['id'][1:]) for x in D['patterns'] for m in x.get('merged', [])] + [0]) + 1)   # لا يُعاد استعمال رقم نمط مدموج
        D['patterns'].append({'id': pid, 'text': args[1], 'status': args[2], 'evidence': [{'uid': args[3], 'era': era, 'note': args[4]}], 'counter': [], 'to_test': [], 'history': [{'session': TODAY, 'status': args[2]}]}); print('نمط جديد', pid)
    else:
        P = next(x for x in D['patterns'] if x['id'] == args[0]); kind = args[1]
        if kind == 'test': P['to_test'].append(args[2])
        else: P['evidence' if kind == 'evidence' else 'counter'].append({'uid': args[2], 'era': era, 'note': args[3], 'date': TODAY})
        if status: P['status'] = status; P['history'].append({'session': TODAY, 'status': status})
        if args[2] in P['to_test'] and kind != 'test': P['to_test'].remove(args[2])
        print(P['id'], 'حُدّث')
    W(p, D)

def link(a, b, typ, grade, note):
    p = os.path.join(KN, 'links.json'); D = J(p, {'links': []})
    lid = 'L%d' % (len(D['links']) + 1); D['links'].append({'id': lid, 'a': a, 'b': b, 'type': typ, 'note': note, 'status': grade, 'era': 'new', 'from': TODAY}); W(p, D); print('رابط', lid)

def flag(uid, reason, frm):
    p = os.path.join(KN, 'revisit.json'); D = J(p, {'revisit': []})
    D['revisit'].append({'uid': uid, 'reason': reason, 'from': frm, 'date': TODAY, 'open': True}); W(p, D)
    s = J(os.path.join(ROOT, 'status.json'))['s'].get(uid, {})
    if s.get('st') == 'studied': status_set(uid, 'revisit')
    print('تنبيه إعادة نظر على', name(uid))

def revisit(uid=None):
    for r in J(os.path.join(KN, 'revisit.json'), {'revisit': []})['revisit']:
        if r['open'] and (not uid or r['uid'] == uid): print('%s ← %s: %s' % (name(r['uid']), name(r['from']), r['reason']))

if __name__ == '__main__':
    a = sys.argv[1:]
    def opt(k, d=None):
        if k in a: i = a.index(k); v = a[i + 1]; del a[i:i + 2]; return v
        return d
    if not a: print(__doc__); sys.exit()
    cmd = a.pop(0)
    if cmd == 'context': context(a[0])
    elif cmd == 'start': start(a[0])
    elif cmd == 'close':
        nc = '--no-change' in a; a = [x for x in a if x != '--no-change']; close(a[0], a[1], a[2], nc)
    elif cmd == 'hyp':
        s, t, e = opt('--session'), opt('--text'), opt('--era', 'new'); hyp(a[0], a[1], a[2], a[3], s, t, e)
    elif cmd == 'q': s = opt('--session'); q(a[0], a[1], *a[2:], session=s)
    elif cmd == 'pattern': e, st = opt('--era', 'new'), opt('--status'); pattern(a, e, st)
    elif cmd == 'link': link(*a[:5])
    elif cmd == 'flag': f = opt('--from'); flag(a[0], a[1], f)
    elif cmd == 'revisit': revisit(a[0] if a else None)
    else: print(__doc__)
