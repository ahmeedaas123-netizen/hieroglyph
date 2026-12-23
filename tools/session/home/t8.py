from t1h import *
LX=L('lem_new.json')
def spell(i):
    c=collections.Counter()
    for k in ['a','o','q','w','xf','xf2']:
        for x in LX.get(k,[]) or []:
            if isinstance(x,dict) and x.get('lm')==i:c[re.sub(r'^AA(?=\d)','Aa',x.get('g') or '').replace('AA','Aa')]+=x.get('k') or 0
    return c
def share(ids,signs):
    for i in ids:
        c=spell(i);n=sum(c.values())
        print(i,BY[i]['t'],n,{s:round(100*sum(v for g,v in c.items() if s in re.split(r'[-:*&]',g))/n) for s in signs} if n else '')
share(['112300','112301','112330','141250','112710','112440','112320','112740','86750','112290','112400'],['T3','N5','N8','S12','S14','Z2','I10','S1','F18','T30','W22'])
share(['69590','851677','70420','69610','69750','70790','69660','70100','70490','69800'],['Y5','U32','Y1','W24','G37','D56','O1','A1'])
share(['34360','854495','35870','34370','35860'],['D36','W10','F51','O1','S39','E8','M17','T14','W3'])
share(['851887','40111','40480','129190','68920','40280','40210','40410','40360'],['P6','P7','D54','N5','P1','O1','M35','Y1','N1'])
share(['203','200','253','600475','127110','227','217','223','221','216','228'],['G25','A50','Y1','N27','N16','O1','M8','Q7','D5','A2','N5','N8'])
share(['600304','43580','129930','43760','43620','43910','43820','43530','43560'],['M13','M14','I10','Y1','M2','I12','N33','D4','N36'])
share(['154340','144980','154400','144990','145120','145140','155110','154940'],['N40','N37','D54','T31','T30','T32','T33','Y1','M2','O1','R8','G7','A1','N31'])
share(['21770','128000','128980','21780','39570','39240','39230'],['N31','O41','D54','I12','O38','O1','F19','F51','V12','M17'])
share(['854561','158600','158640','158520'],['F30','D40','A24','A2','Y1','N23','F27','D46','D37'])
share(['854530','140540','102400','102760','854551'],['A24','D40','Z12','N35A','G41','A25','A19','D42','V28','T30','D54'])
print('mnj', [(i,x['t'],x.get('e') or x.get('d'),ATT.get(i,0)) for i,x in BY.items() if (x.get('t')or'').startswith('mnj') and ATT.get(i,0)>5][:12])
print('mni', [(i,x['t'],x.get('e') or x.get('d'),ATT.get(i,0)) for i,x in BY.items() if (x.get('t')or'') in('mni̯','mini̯','mjni̯')])
print('moor/die & mn');
print('ꜥḥꜥ negated/ sit eat'); 
for t in ['ꜥḥꜥ-ḥmsi̯']: print(find(t,0))
print('ḥwi̯ ꜥḥꜥ');print('mn m vs mn hr per');
print('šdi̯ m rʾ..');
for a,b in [('ꜣḫ-n','r')]:pass
# rm = r-mn vs nfr.yt-r vs šꜣꜥ
for t in ['nfr.yt-r','nfr.yt','šꜣꜥ-r','r-šꜣꜥ','r-šꜣꜥ-m','r-mn-m','r-ḏr']:print(t,[(i,a,b,c,per(i)) for i,a,b,c in find(t)])
