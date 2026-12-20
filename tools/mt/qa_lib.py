import re
exec(open('qa.py').read().split("T={};")[0].split("from names import clean")[1])
def check(de,a):
  why=[]
  if not a: return ['broken']
  for g,fs in G.items():
    if re.search(r'(?<![\wÄÖÜäöüß-])'+re.escape(g)+r'(?![\wÄÖÜäöüß])',de) and not any(f in a for f in fs): why.append('name:'+g)
  if any(r in a for r in REL): why.append('religious')
  if re.search(r'[A-Za-z]{3,}',re.sub(r'\[[^\]]*\]|\([^)]*\)','',a)): why.append('latin')
  if len(a)<0.35*len(de) and len(de)>25: why.append('short')
  return why
def godfix(de,a):
  if re.search(r'Gott|Götter',de): a=re.sub(r'(?<![\u0600-\u06FF])الله(?![\u0600-\u06FF])','الإله',a)
  return a
