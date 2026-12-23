exec(open('/tmp/h.py').read())
def T(i): return ((R[i][5] if len(R[i])>5 else '') or R[i][2] or '').replace('\n',' ')
def f(name,s,rx,n=6,w=190,tr=None):
    k=0;h=[i for i in sorted(s) if re.search(rx,T(i)) and (not tr or re.search(tr,R[i][1]))]
    seen=set();print('**',name,len(h))
    for i in h:
        q=T(i)[:60]
        if q in seen: continue
        seen.add(q);print('  ',i,_ST[i],R[i][1][:110],'|',T(i)[:w]);k+=1
        if k>=n:break
ST=['854555'];DD=['185810'];SD=['150940','150950'];FX=['116430'];FS=['116460']
