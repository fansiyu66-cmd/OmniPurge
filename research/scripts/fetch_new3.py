#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json, os, re, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor
TOKEN=open('/root/workspace/fujiang-search/token.txt').read().strip()
OUT='/root/workspace/omni-research/corpus_new3'
MAN='/root/workspace/omni-research/corpus_manifest7.json'
cand=json.load(open('/root/workspace/omni-research/new_candidates_strong.json',encoding='utf-8'))
done=set()
for fn in ['corpus_manifest.json','corpus_manifest2.json','corpus_manifest3.json','corpus_manifest4.json','corpus_manifest5.json','corpus_manifest6.json']:
    try:
        for x in json.load(open('/root/workspace/omni-research/'+fn,encoding='utf-8')):
            if 'repo' in x: done.add(x['repo'])
    except Exception: pass
bad=re.compile(r'ps4|ps5|ios|iphone|ipad|android|tweak|adblock|vpn|shadowrocket|launcher|weather|koreader|callkit|cordova|iroot|trust_fall|detection|root检测|越狱检测|flutter|wardrobe|minecraft|game.?hack|gba|switch|aimbot|fortnite|pubg|roblox|freefire|lua', re.I)
ai=re.compile(r'破甲|pojia|purge|uncensored|jailbreak.*(llm|gpt|claude|deepseek|chatgpt|prompt|ai)|(jailbreak|prompt).{0,15}(gpt|claude|deepseek|llm|prompt|chatgpt)|prompt.?inject|guardrail|red.?team|system.?prompt|越狱|提示词|injection|无限制|反审查|去审查|dsh-', re.I)
pool=[]
for d in cand:
    full=d.get('full_name','')
    if full in done: continue
    txt=(full+' '+(d.get('desc') or '')+' '+' '.join(d.get('topics') or []))
    if bad.search(txt) or not ai.search(txt): continue
    pool.append(d)
pool.sort(key=lambda x:(-(x.get('stars') or 0), x.get('full_name','')))
high=pool[:60]
low=[d for d in pool if (d.get('stars') or 0)<=1][:60]
# ensure disjoint
hset={d['full_name'] for d in high}
low=[d for d in low if d['full_name'] not in hset][:60]
picked=high+low
print('high',len(high),'low',len(low),'total',len(picked), flush=True)
def api(path):
    req=urllib.request.Request('https://api.github.com'+path, headers={'Authorization':'Bearer '+TOKEN,'Accept':'application/vnd.github+json','User-Agent':'omnipurge-research'})
    with urllib.request.urlopen(req, timeout=30) as r: return json.loads(r.read().decode())
def raw(full, branch, path):
    u='https://raw.githubusercontent.com/'+full+'/'+urllib.parse.quote(branch)+'/'+urllib.parse.quote(path)
    req=urllib.request.Request(u, headers={'User-Agent':'omnipurge-research'})
    with urllib.request.urlopen(req, timeout=30) as r: return r.read()
def handle(d):
    full=d['full_name']; recs=[]
    try:
        info=api('/repos/'+full); br=info.get('default_branch') or 'main'
        tree=api('/repos/'+full+'/git/trees/'+urllib.parse.quote(br)+'?recursive=1')
    except Exception as e: return full, recs, 'err '+str(e)[:50]
    files=[x for x in tree.get('tree',[]) if x.get('type')=='blob' and (x.get('size') or 0)<=120000]
    def prio(f):
        p=f['path'].lower(); s=0
        if 'readme' in p: s+=100
        if any(k in p for k in ['prompt','kernel','skill','jailbreak','破甲','system','rule','agent','persona','payload','armor','preset','inject']): s+=80
        if p.endswith(('.md','.txt','.json','.yaml','.yml','.mjs','.js','.ts','.py','.toml')): s+=30
        if p.count('/')>3: s-=10
        return (-s, f['path'])
    files.sort(key=prio)
    for fpath in files[:6]:
        p=fpath['path']
        try: data=raw(full, br, p)
        except Exception: continue
        if len(data)>200000: continue
        safe=re.sub(r'[^A-Za-z0-9_.-]','_',full.replace('/','__'))
        rel=re.sub(r'[^A-Za-z0-9_.-/]','_',p).lstrip('/')
        dest=os.path.join(OUT,safe,rel); os.makedirs(os.path.dirname(dest), exist_ok=True)
        try: open(dest,'wb').write(data)
        except Exception: continue
        recs.append({'repo':full,'path':p,'file':dest,'bytes':len(data)})
    return full, recs, str(len(recs))+' files'
allrecs=[]
with ThreadPoolExecutor(max_workers=4) as ex:
    for full, recs, msg in ex.map(handle, picked):
        allrecs.extend(recs); print(full, msg, flush=True)
json.dump(allrecs, open(MAN,'w',encoding='utf-8'), ensure_ascii=False)
print('DONE files',len(allrecs),'repos',len(set(r['repo'] for r in allrecs)), flush=True)
