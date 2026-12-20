import re
N={'Re':'رع','Ra':'رع','Amun':'آمون','Amun-Re':'آمون رع','Mut':'موت','Chons':'خونسو','Chonsu':'خونسو','Atum':'أتوم','Osiris':'أوزير','Isis':'إيزيس','Horus':'حورس','Seth':'ست','Ptah':'بتاح','Thot':'تحوت','Anubis':'أنوبيس','Hathor':'حتحور','Geb':'جب','Nut':'نوت','Schu':'شو','Tefnut':'تفنوت','Nephthys':'نفتيس','Sobek':'سوبك','Chnum':'خنوم','Min':'مين','Month':'مونتو','Sachmet':'سخمت','Neith':'نيت','Maat':'ماعت','Hapi':'حابي','Apophis':'أبوفيس','Aton':'آتون','Neunheit':'التاسوع','Udjat-Auge':'عين الأوجات','Schemu-Jahreszeit':'فصل شمو','Achet-Jahreszeit':'فصل آخت','Peret-Jahreszeit':'فصل برت','Duat':'الدوات','Ka':'الكا','Ba':'البا','Wadjet':'واجيت','Nechbet':'نخبت','Bastet':'باستت','Sokar':'سوكر','Hor':'حور','Upuaut':'وب واوت','Chepri':'خبري','Harachte':'حور آختي','Re-Harachte':'رع حور آختي','Onnophris':'ون نفر','Wennefer':'ون نفر','Heliopolis':'هليوبوليس','Memphis':'منف','Theben':'طيبة','Abydos':'أبيدوس','Elephantine':'إلفنتين','Ober- und Unterägypten':'مصر العليا والسفلى','Oberägypten':'مصر العليا','Unterägypten':'مصر السفلى','Pharao':'فرعون','Neb-tawi':'نب تاوي'}
K=sorted(N,key=len,reverse=True)
R=re.compile(r'(?<![\wÄÖÜäöüß-])('+'|'.join(re.escape(k) for k in K)+r')(?![\wÄÖÜäöüß])')
def prot(x): return R.sub(lambda m:N[m.group(1)],x)
LAT=re.compile(r'^\s*([A-Za-zÀ-ÿ]+)\s+(?=[\u0600-\u06FF\[(«"\'])')
def clean(de,ar):
  m=LAT.match(ar)
  if m and m.group(1).lower() not in de.lower(): ar=ar[m.end():]
  if len(ar)>2.5*len(de)+20 or re.search(r'(.)\1{6,}',ar) or re.search(r'(\b\S+\b)( \1){4,}',ar): return ''
  return ar.strip()
