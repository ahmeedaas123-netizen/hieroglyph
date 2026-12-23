import json,gzip,re,collections,glob,pickle,os
H='/home/claude/hieroglyph/'
def L(p):
    d=open(H+p,'rb').read()
    if d[:2]==b'\x1f\x8b': d=gzip.decompress(d)
    return json.loads(d)
TX=L('att/texts.json')
R=[]
for f in sorted(glob.glob(H+'att/t/*.json')):
    R+=L(f[len(H):])
IX={}
def occ(lm):
    k=int(lm)%64
    if k not in IX: IX[k]=L('att/i/%02d.json'%k)
    return [(s,p,R[s]) for s,p in IX[k].get(str(lm),[])]
def yr(r):
    try:d=TX[r[3]][1]
    except: return None
    m=re.findall(r'(\d+)',d or '')
    return (-int(m[0]) if 'ق.م' in d else int(m[0])) if m else None
def src(r):
    try:return TX[r[3]][0][:60]+' '+TX[r[3]][1]
    except:return ''
def both(a,b):
    A={s for s,_,_ in occ(a)};B={s for s,_,_ in occ(b)};return sorted(A&B)
def show(ss,n=6,tr=1):
    for s in list(ss)[:n]:
        r=R[s];print('  #',s,r[1][:110],'|',(r[2] or '')[:200],'|',(r[4] if len(r)>4 and isinstance(r[4],str) else '')[:120],'|',src(r)[-32:])
W=L('words.json');W=W if isinstance(W,list) else W.get('w',W);BY={x['i']:x for x in W};ATT=L('att/lemmas.json')
def find(t,mn=1):
    return [(i,x.get('t'),(x.get('e') or x.get('d') or '')[:40],ATT.get(i,0)) for i,x in BY.items() if x.get('t')==t and ATT.get(i,0)>=mn]
