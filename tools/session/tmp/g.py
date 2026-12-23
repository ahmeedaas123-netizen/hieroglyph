# auto-links: family vs every studied unit
exec(open('/tmp/f.py').read())
import json,sys
_dd=json.load(open('deep.json'))['units']
_ST2=json.load(open('analysis/status.json'))['s']
def L(ids_,skip=(),mn=5):
    out=[]
    for u,v in _dd.items():
        t=v['t']
        x=[i for i in BY if BY[i]['t']==t and ATT.get(i,0)>=5]
        if not x or set(x)&set(ids_): continue
        d=assoc(ids_,x)
        if d['حكم'] in('تجاذب','تنافر'): out.append((d['حكم'],d['x'],f"{t} {d['obs']}/{d['exp']}",u))
    for h in('تجاذب','تنافر'):
        print(h,' · '.join(f"{c} x{b:.1f} {u}" for a,b,c,u in sorted(out,key=lambda z:-z[1]) if a==h))
def AA(n,a,names):
    r=[]
    for t in names.split():
        x=ids(t)
        if not x: r.append(t+' –');continue
        d=assoc(a,x);r.append(f"{t} {d['obs']}/{d['exp']}{'✓' if d['حكم']=='تجاذب' else '✗' if d['حكم']=='تنافر' else '~' if d['حكم'].startswith('لا') else '?'}")
    print('##',n,' | '.join(r))
