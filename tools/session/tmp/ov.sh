# overview of units: bash ov.sh uid...
cat > /tmp/ov.py <<E
exec(open('/tmp/g.py').read())
import json
WL={u['uid']:u for u in json.load(open('analysis/worklist.json'))['units']}
from collections import Counter
for uid in "$*".split():
  for m in WL[uid]['members']:
    s=S([m])
    if len(s)<8: continue
    print('=====',uid,m,BY[m]['t'],(BY[m].get('a') or '')[:40],len(s),dict(Counter(_ST[i][0] for i in s))); L([m])
    f('',{i for i in s if _ST[i][1]!='insc'},'.',13,120); f('i',{i for i in s if _ST[i][1]=='insc'},'.',4,100)
E
cd /home/claude/hieroglyph; bash /tmp/dos.sh $* | cut -c1-120 | grep -E "^=====|^  [0-9]"; python3 -W ignore /tmp/ov.py | sed -E 's/^(   [0-9]+ .{0,75})[^|]*\|/\1|/' | cut -c1-230; rm -rf tools/__pycache__
