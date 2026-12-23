from cq import *
def P(r):
    y=yr(r)
    return None if y is None else 'OK' if y<=-2150 else 'MK' if y<=-1650 else 'NK' if y<=-1069 else 'LP'
def tk(r): return str(r[1]).split(' ')
def nxt(i,n=15,off=1):
    c=collections.Counter()
    for s,p,r in occ(i):
        t=tk(r); q=p+off
        while 0<=q<len(t) and t[q].startswith('='): q+=1 if off>0 else -1
        if 0<=q<len(t): c[t[q]]+=1
    return c.most_common(n)
def per(i): return sorted(collections.Counter(P(r) for _,_,r in occ(i)).items(),key=str)
