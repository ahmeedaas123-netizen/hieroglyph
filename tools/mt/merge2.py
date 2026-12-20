import json,gzip,glob,sys
sys.path.insert(0,'.'); from names import clean
from qa_lib import godfix
todo=json.load(open('todo_hand.json'))
H={}
for f in sorted(glob.glob('hb/*.ar.json')):
  for k,v in json.load(open(f)).items(): H[todo[int(k)]]=v.replace(' ⏎ ','\n')
T={}
for line in open('out.jsonl'):
  d=json.loads(line); a=clean(d['de'],d['ar'])
  if a: T[d['de']]=godfix(d['de'],a)
B='/home/claude/hieroglyph/att/t/'; nh=nm=0
for k in range(128):
  rows=json.load(gzip.open(B+'%03d.json'%k))
  for r in rows:
    r[:]=r[:5]
    if r[2] in H: r+= [H[r[2]],1]; nh+=1
    elif r[2] in T: r.append(T[r[2]]); nm+=1
  open(B+'%03d.json'%k,'wb').write(gzip.compress(json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode(),9,mtime=0))
print('hand-translated unique',len(H),'rows hand',nh,'rows machine',nm)
