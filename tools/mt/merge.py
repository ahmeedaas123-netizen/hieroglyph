import json,gzip,sys
sys.path.insert(0,'.'); from names import clean
T={}
for line in open('out.jsonl'):
  try: d=json.loads(line)
  except Exception: continue
  a=clean(d['de'],d['ar'])
  if a: T[d['de']]=a
B='/home/claude/hieroglyph/att/t/'; n=tot=0
for k in range(128):
  rows=json.load(gzip.open(B+'%03d.json'%k))
  for r in rows:
    r[:]=r[:5]
    tot+=1
    if r[2] in T: r.append(T[r[2]]); n+=1
  open(B+'%03d.json'%k,'wb').write(gzip.compress(json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode(),9,mtime=0))
print('translated sentences',n,'of',tot,'usable translations',len(T))
