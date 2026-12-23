exec(open('/tmp/g.py').read())
def L(n,s,w,m=999,flt=None,st=None,ex=None):
    print('=='+n);seen=set();c=0
    for i in sorted(S(s)):
        t=T(i);k=t[:26]
        if t and k not in seen and (not flt or re.search(flt,t)) and (not st or _ST[i][1] in st) and not(ex and re.search(ex,t)):
            seen.add(k);print(i,_ST[i][0],_ST[i][1],t[:w]);c+=1
            if c>=m:break
B=['150110','150120'];F=['150140'];SF=['154080','859866'];SS=['154240','154260'];RM=['154050'];FEW=['39040','500588','39050','128970','863022'];SUN=['39100','854281'];BOAT=['68850','853792']
cmp([(x,ids(x)) for x in ('ḥsb','pẖr','bnj','ḥḏ','ḥwi̯','qs','jnb','jb','dšr','ḥmsi̯','fꜣi̯','mw','jr.t','ꜥq','ḥfꜣw','wꜣḏ','js','ḏꜣḏꜣ')],[('break',['150110']),('brmed',['150120']),('fire',F),('ḫt',ids('ḫ.t')),('nsr',ids('nsr.t')),('ngi',ids('ngi̯')),('gmgm',ids('gmgm'))]);print()
cmp([(x,ids(x)) for x in ('wrr','ꜥꜣi̯','qmꜣ','wsr','bꜣ','snḏ','nrw','mri̯','jb','ḥr','nṯr','ḏi̯','rḏi̯','ḫꜣs.t','ẖ.t')],[('sfyt',SF),('sfsft',SS),('snḏ',ids('snḏ')),('snḏ.t',ids('snḏ.t')),('nrw',ids('nrw')),('fꜣw',ids('fꜣw'))]);print()
L('break',['150110'],175,75,None,None,'(?!)')
L('fire txt',F,150,60,'ماء|خضر|أحمر|حمراء|يأكل|لا يحرق|تنطفئ|أطفأ|يطفئ|جزيرة|يجلس|عين|أم |حطب|قلب|فم')
