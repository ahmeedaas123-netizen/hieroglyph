#!/usr/bin/env python3
"""propagate.py — ما الجديد في الشبكة لكل كلمة مدروسة منذ آخر جلسة لها.
يقارن روابط الشبكة وأدلة الأنماط بعلامة «ما رآه» التحليل (net_mark في log.json).
الاستعمال: propagate.py [uid] [--mark uid]   (--mark: يسجّل أن الكلمة رأت كل الجديد الآن)"""
import json, os, sys
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'analysis'); KN = os.path.join(A, 'knowledge')
J = lambda p: json.load(open(p))
L = J(os.path.join(KN, 'links.json'))['links']; P = J(os.path.join(KN, 'patterns.json'))['patterns']
WL = {u['uid']: u for u in J(os.path.join(A, 'worklist.json'))['units']}
def key(pid, e): return '%s|%s|%s' % (pid, e['uid'], e.get('note', ''))
def allkeys(): return [key(p['id'], e) for p in P for e in p.get('evidence', []) + p.get('counter', [])]
def logp(u): return os.path.join(A, 'records', u, 'log.json')
def mark_of(u):
    lg = J(logp(u)); return lg.get('net_mark')
def set_mark(u):
    lg = J(logp(u)); lg['net_mark'] = {'L': len(L), 'PE': allkeys()}
    json.dump(lg, open(logp(u), 'w'), ensure_ascii=False, indent=1)
def news(u):
    m = mark_of(u)
    if not m: return None
    lk = [l for l in L[m['L']:] if u in (l['a'], l['b'])]
    seen = set(m['PE']); mine = {p['id'] for p in P for e in p.get('evidence', []) + p.get('counter', []) if e['uid'] == u} | {p['id'] for p in P if u in p.get('to_test', [])}
    pe = [(p['id'], p['text'], e, 'counter' if e in p.get('counter', []) else 'evidence') for p in P if p['id'] in mine for e in p.get('evidence', []) + p.get('counter', []) if e['uid'] != u and key(p['id'], e) not in seen]
    return lk, pe
def name(u): return (WL[u]['t'] + ' ' + (WL[u].get('h') or '')).strip() if u in WL else u
if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['--mark']: set_mark(a[1]); print('سُجّلت علامة', a[1]); sys.exit()
    us = a or sorted(d for d in os.listdir(os.path.join(A, 'records')) if os.path.exists(logp(d)))
    for u in us:
        r = news(u)
        if r is None: print(u, name(u), ': بلا علامة'); continue
        lk, pe = r
        if not (lk or pe) and not a: continue
        print('=== %s %s — روابط جديدة %d، أدلة أنماط جديدة %d' % (u, name(u), len(lk), len(pe)))
        for l in lk:
            o = l['b'] if l['a'] == u else l['a']; print('  %s ↔ %s [%s] %s' % (l['id'], name(o), l['type'], l['note']))
        for pid, t, e, k in pe: print('  %s (%s) %s: %s — %s' % (pid, t[:40], k, name(e['uid']), e.get('note', '')))
