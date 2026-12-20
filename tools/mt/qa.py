import json,re,collections,sys
sys.path.insert(0,'.'); from names import clean
# German name -> acceptable Arabic forms
G={'Re':['رع'],'Mut':['موت'],'Amun':['آمون','امون','أمون'],'Atum':['أتوم','آتوم','اتوم'],'Osiris':['أوزير','أوزوريس','اوزوريس','اوزير'],'Isis':['إيزيس','ايزيس','إيسيس','ايسيس','إيزة'],'Horus':['حورس','حور'],'Seth':['ست','سيت','سث'],'Ptah':['بتاح','فتاح'],'Thot':['تحوت','تحوتي','ثوث','توت'],'Anubis':['أنوبيس','انوبيس','أنوبis'],'Hathor':['حتحور','هاتور','حاتحور'],'Geb':['جب','جيب'],'Nut':['نوت'],'Schu':['شو'],'Tefnut':['تفنوت'],'Nephthys':['نفتيس','نيفتيس','نفتيت'],'Sobek':['سوبك','سبك'],'Chnum':['خنوم'],'Sachmet':['سخمت','سخمت'],'Neith':['نيت'],'Maat':['ماعت','ماآت'],'Neunheit':['التاسوع','تاسوع'],'Chons':['خونسو','خونس'],'Month':['مونتو','منتو'],'Sokar':['سوكر','سكر'],'Aton':['آتون','اتون'],'Apophis':['أبوفيس','عبب','ابوفيس'],'Pharao':['فرعون']}
REL=['قال تعالى','صلى الله','عليه السلام','رضي الله','يسوع','المسيح','الرب يسوع','سبحانه','عز وجل','الإنجيل','القرآن','ﷺ']
T={};C=collections.Counter();flag={}
for line in open('out.jsonl'):
  d=json.loads(line); de,ar=d['de'],d['ar']; a=clean(de,ar); why=[]
  if not a: why.append('broken')
  else:
    for g,fs in G.items():
      if re.search(r'(?<![\wÄÖÜäöüß-])'+re.escape(g)+r'(?![\wÄÖÜäöüß])',de) and not any(f in a for f in fs): why.append('name:'+g)
    if any(r in a for r in REL): why.append('religious')
    if re.search(r'[A-Za-z]{3,}',re.sub(r'\[[^\]]*\]|\([^)]*\)','',a)): why.append('latin')
    if len(a)<0.35*len(de) and len(de)>25: why.append('short')
  for w in why: C[w.split(':')[0]]+=1
  if why: flag[de]=why
print(len(flag),'flagged of',sum(1 for _ in open('out.jsonl')));print(C.most_common())
nc=collections.Counter(w for v in flag.values() for w in v if w.startswith('name:'));print(nc.most_common(15))
json.dump(flag,open('flag.json','w'),ensure_ascii=False)
