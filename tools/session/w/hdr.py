import unicodedata as _u
g=lambda n:_u.lookup('EGYPTIAN HIEROGLYPH '+n)
TX_,FO,IP,I_,HY,HW,OP,DOC='{{تدعمه الشواهد}}','{{تدعمه الصيغة}}','{{استنتاج قوي}}','{{استنتاج محتمل}}','{{فرضية}}','{{فرضية ضعيفة}}','{{غير محسوم}}','{{موثّق}}'
S_,F_,P_,A_,H_,W_='تدعمه الشواهد','تدعمه الصيغة','استنتاج قوي','استنتاج محتمل','فرضية','فرضية ضعيفة'
def r(why,adds,verdict,summ,reps=()): return (why,adds,list(reps),[],[],verdict,summ)
def T_(rows):
    o=['| الاختبار (جمل بلا مكرر) | ملاحَظ / متوقَّع | الحكم |','|---|---|---|']
    for x in rows.strip().split('\n'):
        a,b,c=[y.strip() for y in x.split('|')];o.append(f"| {a} | {b} | { {'+':'تجاذب','-':'تنافر','=':'لا فرق','?':'عيّنة لا تكفي'}[c]} |")
    return '\n'.join(o)
