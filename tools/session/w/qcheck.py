# every «quote» added by rethinkN must be verbatim in a translation of the unit's words (or a linked unit's)
import sys,re,json,collections
sys.path.insert(0,'/home/claude/hieroglyph'); sys.path.insert(0,'/home/claude/w')
from tools.lab import *
def norm(s):
    s=re.sub(r'[ً-ْٰـ]','',s)
    s=re.sub(r'[\*\[\]\(\)‹›⸢⸣〈〉\{\}«»"“”!؟?.,،:؛\-…_⸮|=/]',' ',s)
    return ' '.join(re.sub('[أإآ]','ا',s).replace('ى','ي').split())
D=json.load(open('/home/claude/hieroglyph/deep.json'));mem=collections.defaultdict(list)
for i,u in D['map'].items():
    if ATT.get(i,0): mem[u].append(i)
def tr(u): return [norm(str(R_[k][5])) for i in mem[u] for k in uniq(i) if len(R_[k])>5]
R_=R
g={}; exec(open('rethink%s.py'%sys.argv[1]).read(),g)
links=collections.defaultdict(set)
for a,b in re.findall(r"^L\('(\w+)','(\w+)'",open('ev%s.py'%sys.argv[1]).read(),re.M): links[a].add(b);links[b].add(a)
bad=n=0
for u,v in g['R'].items():
    T=tr(u)+[t for o in links[u] for t in tr(o)]
    for line in v[1]+[b for _,b in v[2]]:
        for q_ in re.findall(r'«([^«»]*)»',line):
            if len(norm(q_).split())<2: continue
            n+=1
            if not any(norm(q_) in t for t in T): bad+=1;print('NOT VERBATIM',u,q_)
    cur=open('/home/claude/hieroglyph/analysis/records/%s/current.md'%u).read()
    if '## اكتشافات بين الكلمات\n' not in cur: bad+=1;print('NO SECTION',u)
print('quotes',n,'bad',bad,'units',len(g['R']));sys.exit(1 if bad else 0)
