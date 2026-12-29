# words.py lemma [sign codes] : counts + unique sentences (compact)
import sys,re,collections
sys.path.insert(0,'/home/claude/hieroglyph')
from tools.lab import *
D=sys.argv[1]; o=occ(D)
P_=collections.Counter();G=collections.Counter();prev=collections.Counter();nxt=collections.Counter();rows=[];seen=set()
for s,p,r in o:
    t=r[1].split(); P_[P(r)]+=1; G[genre(r)]+=1
    a=t[p-1] if 0<p<=len(t) else '^'; b=t[p+1] if p+1<len(t) else '$'; prev[a]+=1; nxt[b]+=1
    w=' '.join(t[max(0,p-5):p+4]); k=re.sub(r'[\W\d_]','',w)[:60]
    if k in seen: continue
    seen.add(k); tr=str(r[2]) if len(r)>2 else ''
    rows.append((P(r),genre(r),w,tr[:110]))
print('occ',len(o),'uniq',len(rows),dict(P_),dict(G))
print('prev',prev.most_common(25)); print('next',nxt.most_common(25))
if len(sys.argv)>2: print(dated(D,sys.argv[2:]))
order={'OK':0,'MK':1,'NK':2,'LP':3,'?':4}
L_=sorted(rows,key=lambda x:order[x[0]]); step=max(1,len(L_)/150)
for i in range(min(150,len(L_))):
    x=L_[int(i*step)]; print(x[0],x[1][:2],'|',x[2][:70],'|',x[3][:90])
