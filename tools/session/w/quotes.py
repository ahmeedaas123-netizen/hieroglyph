# usage: python3 -I quotes.py <contentN> : every «quote» in the entry must be verbatim in an Arabic translation of its words
import sys,re,subprocess
sys.path.insert(0,'/home/claude/hieroglyph'); sys.path.insert(0,'/home/claude/w')
from tools.lab import *
def norm(s):
    s=re.sub(r'[ً-ْٰـ]','',s)
    s=re.sub(r'[\*\[\]\(\)‹›⸢⸣〈〉\{\}«»"“”!؟?.,،:؛\-…_⸮|=/]',' ',s)
    s=re.sub('[أإآ]','ا',s).replace('ى','ي')
    return ' '.join(s.split())
g={}; exec(open('/home/claude/w/content%s.py'%sys.argv[1]).read(),g)
bad=0
for uid,e in g['D'].items():
    d=open('/home/claude/hieroglyph/analysis/records/%s/dossier.md'%uid).read().split('## ١.')[1].split('## ٢.')[0]
    ids=[c[1].strip() for c in (l.split('|') for l in d.splitlines()) if len(c)>5 and c[1].strip().isdigit() and c[4].strip() not in ('0','')]
    U=set().union(*[set(uniq(i)) for i in ids])
    T=[norm(str(R[k][5])) for k in U if len(R[k])>5]
    qs=re.findall(r'«([^«»]*)»',e['disp'])
    for q in qs:
        if not re.search('[ء-ي]',q): continue
        if not all(any(norm(p) in t for t in T) for p in re.split(r'…',q) if norm(p)): bad+=1; print('NOT VERBATIM:',q.replace('**',''))
    print(uid,'quotes',len(qs),'bad',bad)
sys.exit(1 if bad else 0)
