import json,re,sys
d=json.load(open('/home/claude/hieroglyph/rashid_roots.json'))['roots']
for p in sys.argv[1:]:
    print('==',p)
    for e in d:
        if re.search(p,e['r']): print('  ',e['k'],'|',e['r'],'|',e['m'][:95],'|',e.get('d',''))
