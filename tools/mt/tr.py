import ctranslate2,sentencepiece as spm,json,gzip,time,random,sys
def load(d):
  return ctranslate2.Translator(d,device='cpu',inter_threads=1,intra_threads=2,compute_type='int8'),spm.SentencePieceProcessor(d+'/source.spm'),spm.SentencePieceProcessor(d+'/target.spm')
def run(m,sents,prefix=None,bs=32):
  tr,s,t=m; toks=[([prefix] if prefix else [])+s.encode(x,out_type=str)+['</s>'] for x in sents]
  res=tr.translate_batch(toks,max_batch_size=bs,beam_size=2,max_decoding_length=256)
  return [t.decode(r.hypotheses[0]) for r in res]
if __name__=='__main__':
  rows=json.load(gzip.open('/home/claude/hieroglyph/att/t/010.json'))
  random.seed(1); smp=[r[2] for r in random.sample(rows,12) if r[2]]
  sem=load('ct2-opus-mt-tc-bible-big-deu_eng_fra_por_spa-sem'); t0=time.time(); A=run(sem,smp,'>>arb<<'); t1=time.time()
  gw=load('ct2-opus-mt-tc-big-gmw-gmw'); ea=load('ct2-opus-mt-tc-big-en-ar'); E=run(gw,smp,'>>eng<<'); B=run(ea,E); t2=time.time()
  print('direct %.1fs pivot %.1fs'%(t1-t0,t2-t1))
  for x,a,e,b in zip(smp,A,E,B): print('DE:',x,'\nA :',a,'\nEN:',e,'\nB :',b,'\n')
