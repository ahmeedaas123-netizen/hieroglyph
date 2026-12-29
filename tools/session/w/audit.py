# audit.py lemma... : every unique sentence (max 150) + data-driven attractions
import sys,collections
sys.path.insert(0,'/home/claude/hieroglyph')
from tools.lab import *
from tools.lab import _K
for D in sys.argv[1:]:
    U=sorted(uniq(D),key=lambda i:'OK MK NK LP ?'.split().index(P(R[i])))
    print('=====',D,BY.get(D,{}).get('t'),'all',len(occ(D)),'uniq',len(U),per(D,1),gen(D))
    p,n=scan(D,14,3); print('next',nxt(int(D),12)); print('+',' | '.join(p)); print('signs',top(int(D)))
    step=max(1,len(U)/150)
    for k in range(min(150,len(U))):
        i=U[int(k*step)]; t=R[i][1].split(); pos=([p for s,p,r in occ(D) if _K[s]==_K[i]] or [0])[0]
        tr=(R[i][5] if len(R[i])>5 else '') or R[i][2] or ''
        print(P(R[i]),genre(R[i])[:2],'|',' '.join(t[max(0,pos-4):pos+4]),'|',str(tr)[:120])
