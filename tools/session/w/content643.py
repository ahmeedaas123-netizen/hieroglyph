# -*- coding: utf-8 -*-
# تصحيح مجموع الشواهد في ستة مدخلات
from hdr import *
D={}
for _n,_u,_old,_new in [(494,'r871598',24,23),(499,'r874751',36,35),(501,'r870671',20,19),(502,'r872318',20,19),(505,'r872453',19,17),(507,'r866060',18,15)]:
    _g={}; exec(open(f'/home/claude/w/content{_n}.py',encoding='utf-8').read(),_g)
    _e=_g['D'][_u]
    _h=f'، {_old} شاهداً)'; assert _h in _e['disp'],_u
    _e['disp']=_e['disp'].replace(_h,f'، {_new} شاهداً)')
    _e['ref']=_e['ref'].replace(f'كلها ({_old})',f'كلها ({_new})')
    D[_u]=_e
