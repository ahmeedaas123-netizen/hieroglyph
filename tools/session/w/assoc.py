# assoc.py lemma label=regex ...
import sys,re
sys.path.insert(0,'/home/claude/hieroglyph')
from tools.lab import *
D=sys.argv[1];a=S(D)
for x in sys.argv[2:]:
    n,p=x.split('=',1); r=assoc(D,'re:'+p); print(n,r.get('obs'),r.get('exp'),r.get('حكم'))
