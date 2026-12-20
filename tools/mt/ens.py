import json,re,sys,random,time
sys.path.insert(0,'.'); from tr import load; from names import prot,clean; from qa_lib import check,godfix
def gen(m,X,prefix,beam=4,n=1):
  tr,s,t=m; toks=[([prefix] if prefix else [])+s.encode(x,out_type=str)[:300]+['</s>'] for x in X]
  res=tr.translate_batch(toks,max_batch_size=32,beam_size=beam,num_hypotheses=n,max_decoding_length=320,repetition_penalty=1.1)
  return [[t.decode(h) for h in r.hypotheses] for r in res]
if __name__=='__main__':
  flag=json.load(open('flag.json')); random.seed(7); X=random.sample(list(flag),120)
  D=load('ct2-opus-mt-tc-bible-big-deu_eng_fra_por_spa-sem'); GW=load('ct2-opus-mt-tc-big-gmw-gmw'); EA=load('ct2-opus-mt-tc-big-en-ar')
  t0=time.time()
  c1=gen(D,X,'>>arb<<',4,3); c2=gen(D,[prot(x) for x in X],'>>arb<<',4,2)
  en=[h[0] for h in gen(GW,X,'>>eng<<',2,1)]; c3=gen(EA,en,None,4,2)
  print('time %.0fs'%(time.time()-t0))
  fixed=0
  for k,x in enumerate(X):
    cands=[godfix(x,clean(x,a)) for a in c1[k]+c2[k]+c3[k]]
    best=min(cands,key=lambda a:(len(check(x,a)),-len(a)*0))
    if not check(x,best): fixed+=1
    if k<10: print('DE:',x[:160],'\nOLD flags:',flag[x],'\nNEW:',best[:200],check(x,best),'\n')
  print('fixed',fixed,'of',len(X))
