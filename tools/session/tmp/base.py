exec(open('/tmp/r210.py').read().split("cmp([(x,ids(x)) for x in ('ḥsb'")[0])
import subprocess
def mem(u):
    o=subprocess.run(['bash','/tmp/ov2.sh',u],capture_output=True,text=True).stdout.split('=====')[1]
    return re.findall(r'^  (\d+) (\S+) (\d+) u\d+ (.*)',o,re.M)
def p(a,s):
    try:D(a,s)
    except Exception as e:print(a,e)
def W_(a,b,w=200):
    for i in range(a,b+1):
        if T(i):print(i,_ST[i],T(i)[:w])
    print('--')
def unit(u,w=165,big=45,small=14):
    M=mem(u)
    for i,x,c,gl in M[:14]:
        print('##',i,x,c,gl[:75]);L('',[i],w,big if int(c)>30 else small,None,None,r'لا توجد ترجمة')
    return [m[0] for m in M]
