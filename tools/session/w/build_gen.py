import sys
c,r,n=sys.argv[1:4]
s=open('/home/claude/w/build24.py').read().replace('content22 as',f'content{c} as').replace('rethink24 as',f'rethink{r} as')
a=s.index("GR,FA,JW=");b=s.index('# —— إعادة النظر')
hd='''def newp(G,grade,u,note,group):
    q(K.pattern,['new',G,grade,N.get(u,u),note]);p='analysis/knowledge/patterns.json';_D=K.J(p);_P=_D['patterns'][-1];_P['group']=group;K.W(p,_D);return _P['id']
'''
open(f'/home/claude/w/build{n}.py','w').write(s[:a]+hd+open(f'/home/claude/w/ev{n}.py').read()+'\n'+s[b:])
