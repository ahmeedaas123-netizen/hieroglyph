import sys,io,contextlib;sys.path.insert(0,'/home/claude/hieroglyph')
from tools.lab import *
for u in sys.argv[1:]:
    f=io.StringIO()
    with contextlib.redirect_stdout(f): brief(u,3,5)
    for l in f.getvalue().split('\n'):
        print(l[:700] if l.startswith('  +') else l[:330] if l.startswith('  ') and not l.startswith('    ') else re.sub(r'\s+',' ',l)[:215])
    W=L('analysis/worklist.json');x=W[u] if isinstance(W,dict) and u in W else next(z for z in (W if isinstance(W,list) else W.get('units')) if z['uid']==u)
    for i in sorted((i for i in x['members'] if ATT.get(i,0)>5 or sum(spell(i).values())>10),key=lambda i:-ATT.get(i,0))[:7]: print('   sig',i,BY[i]['t'],top(i,8))
