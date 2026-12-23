cd /home/claude/w; python3 - "$@" <<'P'
import re,sys,json
sys.path.insert(0,'/home/claude/w');import importlib
c,r=sys.argv[1:3]
C=importlib.import_module('content'+c).D;R=importlib.import_module('rethink'+r).R
s=open('shot14.py').read()
s=re.sub(r"U=\[.*?\]","U="+repr(list(C)+list(R)),s,count=1);s=re.sub(r"if u in\(.*?\):","if u in%r:"%(tuple(C),),s,count=1)
open('shotx.py','w').write(s);open('/tmp/cu','w').write(' '.join(C))
P
curl -sI localhost:8123/index.html | head -1 | grep -q 200 || { cd /home/claude/hieroglyph; nohup python3 -m http.server 8123 >/dev/null 2>&1 & sleep 2; }
cd /home/claude/w; timeout 280 python3 shotx.py | grep -oE "^r[0-9]+|[0-9]+, (True|False), [0-9]+|errors.*" | paste -sd' '
python3 - <<'P'
from PIL import Image
f=[Image.open('/home/claude/w/'+u+x+'.png') for u in open('/tmp/cu').read().split() for x in('','b')]
w,h=f[0].size;c=Image.new('RGB',(w*len(f),h))
for i,m in enumerate(f):c.paste(m,(i*w,0))
c.resize((c.width//2,h//2)).save('/home/claude/w/c.png')
P
