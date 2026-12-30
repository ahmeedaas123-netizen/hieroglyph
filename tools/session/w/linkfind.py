# usage: python3 -I linkfind.py <uid>...  — other studied units sharing sentences with this unit
import sys,json,collections
sys.path.insert(0,'/home/claude/hieroglyph')
from tools.lab import *
import tools.lab as L_
d=json.load(open('/home/claude/hieroglyph/deep.json'));U=d['units'];W=d['map']
mem=collections.defaultdict(list)
for i,u in W.items():
    if ATT.get(i,0): mem[u].append(i)
SENT={u:L_.uniq(m) for u,m in mem.items() if m}
INV=collections.defaultdict(set)
for u,s in SENT.items():
    for x in s: INV[x].add(u)
ST=L_._ST;N=L_._N
prof={u:collections.Counter(ST[i] for i in s) for u,s in SENT.items()}
def exp(a,b): return sum(prof[a][s]*prof[b][s]/N[s] for s in prof[a])
for t in sys.argv[1:]:
    A=SENT.get(t,set()); c=collections.Counter(u for x in A for u in INV[x] if u!=t)
    L=[]
    for u,o in c.items():
        e=exp(t,u)
        if o>=2 and o>=3*e+1: L.append(((o-e)/(e+0.5)**.5,o,e,u))
    L.sort(reverse=True)
    r=U[t];print('#####',t,r['t'],r.get('mean'),'sent',len(A),'| links',[x['o'] for x in r['net'].get('l',[])])
    for _,o,e,u in L[:7]:
        print('  ==',u,U[u]['t'],U[u].get('mean'),'obs %d exp %.1f'%(o,e))
        seen=0
        for x in sorted(A&SENT[u]):
            if len(R[x])>5 and R[x][5]:
                print('      ',ST[x][0],ST[x][1][:2],R[x][1][:60],'|',str(R[x][5])[:130]);seen+=1
            if seen==2: break
