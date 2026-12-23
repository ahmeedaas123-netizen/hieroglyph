# يفحص كل «اقتباس» من 3 كلمات فأكثر: هل كلماته بترتيبها في ترجمة شاهد واحد؟  qchk.py [uid…|contentNN rethinkNN]
import re,sys,os,glob,importlib
sys.path.insert(0,'/home/claude/w')
exec(open('/tmp/g.py').read())
def nz(s):
    s=re.sub(r'[\u064b-\u0652\u0640]','',s); s=re.sub('[أإآٱ]','ا',s).replace('ى','ي').replace('ؤ','و').replace('ئ','ي')
    return s
def toks(s): return re.findall(r'[\u0621-\u064a]+',nz(s))
def clean(s): return re.sub(r'[⸢⸣〈〉\[\]‹›]','',s)
C=[]
for i in range(len(R)):
    t=T(i) or ''
    a=toks(clean(t)); b=toks(clean(re.sub(r'\([^()]*\)',' ',t))); C.append((i,a,b))
from collections import defaultdict
IX=defaultdict(set)
for i,a,b in C:
    for w in set(a)|set(b): IX[w].add(i)
def seq(q,s,gap=3):
    for st in [k for k,w in enumerate(s) if w==q[0]]:
        p=st;ok=1
        for w in q[1:]:
            n=next((k for k in range(p+1,min(p+2+gap,len(s))) if s[k]==w),None)
            if n is None: ok=0;break
            p=n
        if ok:return True
    return False
def chk(q):
    k=toks(q)
    if len(k)<3:return None
    sets=[IX.get(w,set()) for w in k]
    I=set.intersection(*sets)
    for i in I:
        if seq(k,C[i][1]) or seq(k,C[i][2]): return ('ok',i)
    cnt=defaultdict(int)
    for s in sets:
        for i in s: cnt[i]+=1
    if not cnt:return ('NO',0,None)
    b=max(cnt,key=lambda i:(cnt[i],-len(C[i][1])))
    return ('NO',round(cnt[b]/len(k),2),b)
def scan(name,txt):
    n=bad=0
    for ln in txt.split('\n'):
        for q in re.findall(r'«([^«»]+)»',ln):
            for part in re.split(r'…|\.\.\.',q):
                r=chk(part)
                if r is None: continue
                n+=1
                if r[0]!='ok': bad+=1;print(name,'|',part.strip(),'|',r[1],r[2],'|',(T(r[2])[:170].replace('\n',' ') if r[2] is not None else ''))
    return n,bad
args=sys.argv[1:]; N=B=0
if args and args[0].startswith('content'):
    D=importlib.import_module(args[0]).D; items=[(u,d['disp']) for u,d in D.items()]
    if len(args)>1: items+=[(u,str(x)) for u,x in importlib.import_module(args[1]).R.items()]
else:
    fs=[f'analysis/records/{u}/current.md' for u in args] or sorted(glob.glob('analysis/records/*/current.md'))
    items=[]
    for f_ in fs:
        s=open(f_,encoding='utf8').read(); m=re.search(r'<!-- عرض -->(.*?)<!-- /عرض -->',s,re.S); items.append((f_.split('/')[2],m.group(1) if m else ''))
for u,t in items:
    a,b=scan(u,t.replace('\\n','\n'));N+=a;B+=b
print('TOTAL',N,'BAD',B)
