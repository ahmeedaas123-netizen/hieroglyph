exec(open('/tmp/u1.py').read().split("RD=[")[0])
def C(n,**k):
    pass
def cmp(pairs,tests):
    for n,b in tests:
        print('·',n,end=' ')
        for t,a in pairs:
            d=assoc(a,b);print(f"| {t} {d['obs']}/{d['exp']} x{d['x']} {'✓' if d['حكم']=='تجاذب' else '✗' if d['حكم']=='تنافر' else '~' if d['حكم'].startswith('لا') else '?'}",end=' ')
        print()
def ids(t,r='.',mn=5): return [i for i in BY if BY[i]['t']==t and ATT.get(i,0)>=mn and re.search(r,BY[i].get('a')or'')]
