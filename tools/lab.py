#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""مختبر الشواهد: اختبارات قابلة للإعادة لكل حكم في التحليل.
الاستعمال: cd المستودع ثم  python3 -c "from tools.lab import *; print(assoc('44430','69300'))"  أو import من سكربت.
لماذا: العدّ وحده يخدع. نحو خُمس الجمل نُسخ متكررة من نص واحد (متون الأهرام، قادش)، وغياب كلمتين معًا قد يكون سببه نوع النص.
- occ/per/nxt/spell : شواهد، عصور، ما يلي، كتابات.   - uniq : جمل بلا نسخ مكررة.
- assoc(a,b) : الاجتماع الملاحَظ مقابل المتوقَّع داخل كل (عصر × نوع نص). x>1 تجاذب، x<1 تنافر، z قوة الدليل.
- dated(lemma,signs) : نسبة كل علامة في كتابة الكلمة عبر العصور، من هيروغليفية الجملة نفسها."""
import json,gzip,re,collections,glob,os,math
H=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/'
def L(p):
    d=open(H+p,'rb').read()
    return json.loads(gzip.decompress(d) if d[:2]==b'\x1f\x8b' else d)
TX=L('att/texts.json');R=[]
for f in sorted(glob.glob(H+'att/t/*.json')): R+=L(f[len(H):])
_W=L('words.json');_W=_W if isinstance(_W,list) else _W.get('w',_W);BY={x['i']:x for x in _W};ATT=L('att/lemmas.json');_IX={}
def occ(lm):
    k=int(lm)%64
    if k not in _IX:_IX[k]=L('att/i/%02d.json'%k)
    return [(s,p,R[s]) for s,p in _IX[k].get(str(lm),[])]
def S(x):
    """جمل: من رقم كلمة، أو تعبير نمطي على النقل الصوتي (يبدأ بـ re:)، أو مجموعة، أو قائمة منها"""
    if isinstance(x,(set,frozenset)): return set(x)
    if isinstance(x,(list,tuple)): return set().union(*map(S,x))
    if x.startswith('re:'): p=re.compile(x[3:]);return {i for i,r in enumerate(R) if p.search(r[1])}
    return {s for s,_,_ in occ(x)}
def yr(r):
    try:d=TX[r[3]][1]
    except Exception:return None
    m=re.findall(r'(\d+)',d or '');return (-int(m[0]) if 'ق.م' in d else int(m[0])) if m else None
def P(r):
    y=yr(r);return '?' if y is None else 'OK' if y<=-2150 else 'MK' if y<=-1650 else 'NK' if y<=-1069 else 'LP'
def genre(r):
    t=(TX[r[3]][0] if r[3] in TX else '') if isinstance(TX,dict) else TX[int(r[3])][0]
    for g,p in(('pyr',r'\bPT \d|Pyramidentext'),('dead',r'\bTb \d|\bCT \d|Totenbuch'),('med',r'Mediz|medic|Heilmittel|Erfahr|Papyr.*(Smith|Ebers)|pEbers|pSmith|Chirurg|Magi'),('teach',r'Lehre|Sinuhe|Baue|Märchen|Geschicht|Schiffbr|Erzähl|Admon|Neferti|Lebensm'),
        ('letter',r'Brief|Letter|Verwalt|Akte|Rechn|Inventar|recto|verso|frame'),('hymn',r'Hymn|Gebet|Lied|Ritual|Gesäng|Buch')):
        if re.search(p,t,re.I):return g
    return 'insc'
_NM=re.compile(r'\b(Wnjs|Ttj|Ppy|Nfr-kꜣ-Rꜥw|Mr[.,]?[yn][.,]?-?Rꜥw|Nmt,j-m-zꜣ≡f|Nj,t|Jḫ,t-wt,t|Wsr,w|Wsjr)\b')
def key(i): return re.sub(r'[^\wꜣꜥḥḫẖšṯḏṱ ]|=\S+|!!|\bp[nw]\b','',re.sub(r'\s+',' ',_NM.sub('N',R[i][1]))).replace(' ','')
_K=[key(i) or str(i) for i in range(len(R))];_ST=[(P(r),genre(r)) for r in R]
_first={};[_first.setdefault(k,i) for i,k in enumerate(_K)]
def uniq(x): return {_first[_K[i]] for i in S(x)}
_U=set(_first.values());_N=collections.Counter(_ST[i] for i in _U)
def assoc(a,b,show=False):
    A,B=uniq(a),uniq(b);n=collections.Counter(_ST[i] for i in A);m=collections.Counter(_ST[i] for i in B)
    o=len(A&B);e=sum(n[s]*m[s]/_N[s] for s in n);v=sum(n[s]*m[s]/_N[s]*(1-m[s]/_N[s]) for s in n)
    d=dict(a=len(A),b=len(B),obs=o,exp=round(e,1),x=round(o/e,2) if e else None,z=round((o-e)/math.sqrt(v),1) if v else None)
    d['حكم']='عيّنة لا تكفي' if e<5 and o<5 else 'تجاذب' if d['z']>=3 else 'تنافر' if d['z']<=-3 else 'لا فرق عن المصادفة'
    return d
def per(x,u=False): return dict(collections.Counter(_ST[i][0] for i in (uniq(x) if u else S(x))))
def gen(x): return dict(collections.Counter(_ST[i][1] for i in uniq(x)))
def nxt(i,n=15,off=1):
    c=collections.Counter();seen=set()
    for s,p,r in occ(i):
        if _K[s] in seen: continue
        seen.add(_K[s]);t=r[1].split(' ');q=p+off
        while 0<=q<len(t) and t[q].startswith('='): q+=1 if off>0 else -1
        if 0<=q<len(t): c[t[q]]+=1
    return c.most_common(n)
import unicodedata
def gname(c):
    try:n=unicodedata.name(c).split()[-1]
    except ValueError:return c
    m=re.match(r'([A-Z]+)0*(\d+)([A-Z]*)$',n);return (('Aa' if m[1]=='AA' else m[1])+m[2]+m[3]) if m else n
def glyph(s,p):
    """كتابة الكلمة رقم p في الجملة، إن تطابق عدد الكتل مع الكلمات بلا اللواحق"""
    g=[x for x in R[s][0].split(' ') if x];t=R[s][1].split(' ')
    if len(g)==len(t): return g[p] if p<len(g) else None
    k=[j for j,x in enumerate(t) if not x.startswith('=')]
    return g[k.index(p)] if len(g)==len(k) and p in k else None
def dated(lm,signs):
    c=collections.defaultdict(collections.Counter)
    for s,p,r in occ(lm):
        g=glyph(s,p)
        if not g or '…' in g: continue
        q=_ST[s][0];c[q]['n']+=1;G={gname(x) for x in g}
        for x in signs:
            if x in G:c[q][x]+=1
    return {q:(v['n'],{x:round(100*v[x]/v['n']) for x in signs}) for q,v in sorted(c.items(),key=lambda t:'OK MK NK LP ?'.split().index(t[0]))}
def go(t,x,n=6,w=230):
    x=sorted(uniq(x));print('**',t,len(x))
    for i in x[::max(1,len(x)//n)][:n]: print('  #',i,_ST[i],R[i][1][:150],'|',((R[i][5] if len(R[i])>5 else '') or R[i][2] or '')[:w])
def find(t,mn=1): return [(i,x.get('t'),(x.get('a') or x.get('e') or '')[:40],ATT.get(i,0)) for i,x in BY.items() if x.get('t')==t and ATT.get(i,0)>=mn]
_SL=None
def _inv():
    global _SL
    if _SL is None:
        _SL=collections.defaultdict(set)
        for k in range(64):
            if k not in _IX:_IX[k]=L('att/i/%02d.json'%k)
            for lm,v in _IX[k].items():
                for s,_ in v:
                    if s in _U:_SL[s].add(lm)
    return _SL
def scan(a,n=25,mn=4,neg=10):
    """كل كلمات القاموس التي تتجاذب مع a أو تتنافر معها داخل العصر والنوع نفسه: اكتشاف لا يعتمد على ما نتوقعه"""
    sl=_inv();A=uniq(a);na=collections.Counter(_ST[i] for i in A);ob=collections.Counter(l for i in A for l in sl.get(i,()))
    tot=getattr(scan,'tot',None)
    if tot is None:
        tot=collections.defaultdict(collections.Counter)
        for i,ls in sl.items():
            for l in ls: tot[l][_ST[i]]+=1
        scan.tot=tot
    me=set(map(str,a)) if isinstance(a,(list,tuple,set)) else {str(a)};out=[]
    for l,m in tot.items():
        if l in me or l not in BY: continue
        e=sum(na[s]*m[s]/_N[s] for s in na if s in m);o=ob.get(l,0)
        if (o>=mn or e>=neg) and e>0: out.append(((o-e)/math.sqrt(e),o,round(e,1),l))
    out.sort(reverse=True);f=lambda t:f"{BY[t[3]]['t']}«{(BY[t[3]].get('a') or '')[:16]}» {t[1]}/{t[2]}"
    return [f(t) for t in out[:n]],[f(t) for t in out[::-1] if t[0]<=-3][:12]
def brief(uid,ex=5,top=9):
    """ملف قصير لكلمة: الأعضاء، العصور، ما يلي، التجاذب، أمثلة موزّعة على العصور بلا نسخ مكررة"""
    W=L('analysis/worklist.json');W=W if isinstance(W,list) else W.get('units') or W.get('u') or W
    x=W[uid] if isinstance(W,dict) else next(u for u in W if u['uid']==uid)
    ms=sorted((i for i in x['members'] if ATT.get(i,0)),key=lambda i:-ATT[i]);print('=====',uid,x['t'],'root:',(BY.get(uid[1:],{}) or {}).get('a'),'| أعضاء',x['nMem'],'شواهد',x['att'])
    for i in ms: print(' ',i,BY[i]['t'],ATT[i],'u%d'%len(uniq(i)),(BY[i].get('a') or '')[:60],per(i,1) if ATT[i]>15 else '',(BY[i].get('g') or '')[:20] if isinstance(BY[i].get('g'),str) else '')
    for i in [m for m in ms if ATT[m]>=8][:top]:
        p,ng=scan(i,16 if ATT[i]>40 else 8,3);print('##',i,BY[i]['t'],(BY[i].get('a') or '')[:40],'\n  يليه',' '.join(f'{a}{b}' for a,b in nxt(i,10)),'\n  +',' | '.join(p),'\n  -',' | '.join(ng))
        q=uniq(i);c=collections.Counter()
        for g,w in sorted(((k,sum(spell(i).values()) and v) for k,v in spell(i).items()),key=lambda t:-t[1])[:0]: pass
        d=collections.defaultdict(list)
        for s in sorted(q): d[_ST[s][0]].append(s)
        for e in('OK','MK','NK','LP'):
            v=d.get(e,[])
            for s in v[len(v)//(2*ex)::max(1,len(v)//ex)][:max(1,ex if ATT[i]>60 else 2)]: print('   ',e,_ST[s][1],s,R[s][1][:95],'|',((R[s][5] if len(R[s])>5 else '') or R[s][2])[:135])
_LX=None
def spell(i):
    global _LX
    if _LX is None:_LX=L('lem_new.json')
    c=collections.Counter()
    for k in['a','o','q','w','xf','xf2']:
        for x in _LX.get(k,[]) or []:
            if isinstance(x,dict) and x.get('lm')==i:c[(x.get('g') or '').replace('AA','Aa')]+=x.get('k') or 0
    return c
def share(ids,signs):
    for i in ids:
        c=spell(i);n=sum(c.values());print('  ',i,BY[i]['t'],n,{s:round(100*sum(v for g,v in c.items() if s in re.split(r'[-:*&]',g))/n) for s in signs} if n else '')
def top(i,n=8):
    c=spell(i);t=sum(c.values());k=collections.Counter()
    for g,v in c.items():
        for s in set(re.split(r'[-:*&]',g)):k[s]+=v
    return [(s,round(100*v/t)) for s,v in k.most_common(n)] if t else []
