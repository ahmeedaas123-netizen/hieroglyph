# بحث عن عبارات في السجلات: python3 pg.py كلمة ...
import sys,re,glob
for w in sys.argv[1:]:
    n=0
    for p in glob.glob('/home/claude/hieroglyph/analysis/records/*/current.md'):
        t=open(p,encoding='utf8').read()
        for m in re.finditer(re.escape(w),t):
            n+=1
            if n<4: print(w,'|',p.split('/')[-2],'|',t[max(0,m.start()-70):m.end()+60].replace('\n',' '))
            break
    print('##',w,n)
