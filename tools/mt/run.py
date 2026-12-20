import json,gzip,glob,os,re,sys,time
sys.path.insert(0,'.'); from tr import load
rows=[]
for k in range(128): rows+=json.load(gzip.open('/home/claude/hieroglyph/att/t/%03d.json'%k))
de=[r[2] for r in rows]
first=set()
for f in glob.glob('/home/claude/hieroglyph/att/i/*.json'):
  for lm,l in json.load(gzip.open(f)).items():
    for k,p in l[:20]: first.add(k)
order=[];seen=set()
for k in sorted(range(len(de)),key=lambda k:(k not in first,k)):
  x=de[k]
  if x and x not in seen: seen.add(x); order.append(x)
done=set()
if os.path.exists('out.jsonl'):
  for line in open('out.jsonl'): done.add(json.loads(line)['de'])
todo=[x for x in order if x not in done]
print('todo',len(todo),flush=True)
tr,s,t=load('ct2-opus-mt-tc-bible-big-deu_eng_fra_por_spa-sem')
def segs(x): return [p for p in re.split(r'\n+',x) if p.strip()]
out=open('out.jsonl','a'); B=256; t0=time.time(); n=0
for i in range(0,len(todo),B):
  chunk=todo[i:i+B]; flat=[];idx=[]
  for j,x in enumerate(chunk):
    for p in segs(x): flat.append(p); idx.append(j)
  ordr=sorted(range(len(flat)),key=lambda q:len(flat[q]))
  toks=[['>>arb<<']+s.encode(flat[q],out_type=str)[:300]+['</s>'] for q in ordr]
  res=tr.translate_batch(toks,max_batch_size=64,beam_size=1,max_decoding_length=320,repetition_penalty=1.1)
  outp=[None]*len(flat)
  for q,r in zip(ordr,res): outp[q]=t.decode(r.hypotheses[0])
  agg={}
  for q,j in enumerate(idx): agg.setdefault(j,[]).append(outp[q])
  for j,x in enumerate(chunk):
    out.write(json.dumps({'de':x,'ar':'\n'.join(agg.get(j,[]))},ensure_ascii=False)+'\n')
  out.flush(); n+=len(chunk)
  if (i//B)%10==0: print(n,'%.0fs'%(time.time()-t0),flush=True)
print('DONE',n,flush=True)
