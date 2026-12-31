import json
p='rashid_roots.json'
d=json.load(open(p));h={x['k'] for x in d['roots']}
d['roots']+=[x for x in json.load(open('tools/session/roots_video.json')) if x['k'] not in h]
json.dump(d,open(p,'w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
