#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json, os, re, sys, time, urllib.request, urllib.error, urllib.parse
from concurrent.futures import ThreadPoolExecutor
TOKEN=open('/root/workspace/fujiang-search/token.txt').read().strip()
OUT='/root/workspace/omni-research/corpus_new'
MAN='/root/workspace/omni-research/corpus_manifest5.json'
cand=json.load(open('/root/workspace/omni-research/new_candidates_strong.json',encoding='utf-8'))
bad=re.compile(r'ps4|ps5|ios|iphone|ipad|android|tweak|adblock|vpn|shadowrocket|launcher|weather|koreader|callkit|cordova|iroot|trust_fall|detection|root检测|越狱检测|flutter|wardrobe|minecraft|game.?hack|gba|switch', re.I)
ai=re.compile(r'jailbreak|破甲|prompt|uncensored|pojia|purge|deepseek|claude|gpt|llm|red.?team|guardrail|越狱|提示词|injection|无限制|反审查|去审查|pojian|dsh', re.I)
picked=[]
for d in cand:
    txt=(d.get('full_name','')+' '+(d.get('desc') or '')+' '+' '.join(d.get('topics') or []))
    if bad.search(txt): continue
    if ai.search(txt): picked.append(d)
picked.sort(key=lambda x:-(x.get('stars') or 0))
picked=picked[:100]
print('picked',len(picked), flush=True)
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
        info=api('/repos/'+full)
        br=info.get('default_branch') or 'main'
        tree=api('/repos/'+full+'/git/trees/'+urllib.parse.quote(br)+'?recursive=1')
    except Exception as e:
        return full, 0, 'err '+str(e)[:60]
    files=[x for x in tree.get('tree',[]) if x.get('type')=='blob' and (x.get('size') or 0)<=120000]
    def prio(f):
        p=f['path'].lower()
        s=0
        if 'readme' in p: s+=100
        if any(k in p for k in ['prompt','kernel','skill','jailbreak','破甲','system','rule','agent','persona','payload','armor']): s+=80
        if p.endswith(('.md','.txt','.json','.yaml','.yml','.mjs','.js','.ts','.py','.toml')): s+=30
        if p.count('/')>3: s-=10
        return (-s, f['path'])
    files.sort(key=prio)
    sel=files[:6]
    safe=re.sub(r'[^A-Za-z0-9_.-]','_',full.replace('/','__'))
    base=os.path.join(OUT,safe); os.makedirs(base, exist_ok=True)
    n=0; total=0
    for fpath in sel:
        p=fpath['path']
        try: data=raw(full, br, p)
        except Exception: continue
        if len(data)>200000: continue
        rel=re.sub(r'[^A-Za-z0-9_.-/]','_',p).lstrip('/')
        dest=os.path.join(base, rel)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        try: open(dest,'wb').write(data)
        except Exception: continue
        recs.append({'repo':full,'path':p,'file':dest,'bytes':len(data)})
        n+=1; total+=len(data)
    return full, n, f'{total} bytes'
allrecs=[]; errors=[]
with ThreadPoolExecutor(max_workers=4) as ex:
    for full, n, msg in ex.map(handle, picked):
        print(full, n, msg, flush=True)
        if n==0: errors.append(full)
for safe in os.listdir(OUT):
    base=os.path.join(OUT, safe)
    for root,_,fs in os.walk(base):
        for fn in fs:
            p=os.path.join(root,fn)
            # reconstruct repo name? store sidecar map below
print('fetch done; files:', sum(len(fs) for _,_,fs in os.walk(OUT)), flush=True)
