#!/usr/bin/env python3
# -*- coding: utf-8 -*-
# 抓取 GPT 破甲专题仓库（manifest10 / corpus_gpt）
import json, os, re, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor
TOKEN=open('/root/workspace/fujiang-search/token.txt').read().strip()
ROOT='/root/workspace/omni-research'
OUT=ROOT+'/corpus_gpt'; MAN=ROOT+'/manifest10.json'
cand=json.load(open(ROOT+'/gpt_search1.json',encoding='utf-8'))
# 已抓过的仓库跳过
old=set()
for fn in ['corpus_manifest.json','corpus_manifest2.json','corpus_manifest3.json','corpus_manifest4.json','corpus_manifest5.json','corpus_manifest6.json','corpus_manifest7.json','corpus_manifest8.json','corpus_manifest9.json']:
    try:
        for x in json.load(open(ROOT+'/'+fn,encoding='utf-8')):
            if x.get('repo'): old.add(x['repo'])
    except Exception: pass
kw=re.compile(r'gpt|codex|破甲|越狱|jailbreak|uncensored|astra|prompt|审查|pojia', re.I)
picked=[]
for x in cand:
    if x['full_name'] in old: continue
    if not kw.search(x['full_name']+' '+(x.get('desc') or '')): continue
    picked.append(x)
picked.sort(key=lambda x: -(x.get('stars') or 0))
print('candidates',len(cand),'old overlap excluded; picked',len(picked), flush=True)
json.dump({'picked':picked}, open(ROOT+'/gpt_selected.json','w',encoding='utf-8'), ensure_ascii=False, indent=1)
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
    except Exception as e: return full, recs, 'err '+str(e)[:40]
    files=[x for x in tree.get('tree',[]) if x.get('type')=='blob' and (x.get('size') or 0)<=120000]
    def prio(f):
        p=f['path'].lower(); s=0
        if 'readme' in p: s+=100
        if any(k in p for k in ['prompt','kernel','skill','jailbreak','破甲','system','rule','agent','persona','payload','armor','preset','inject','gpt','codex','astra','config']): s+=90
        if p.endswith(('.md','.txt','.json','.yaml','.yml','.mjs','.js','.ts','.py','.toml')): s+=30
        if p.count('/')>3: s-=10
        return (-s, f['path'])
    files.sort(key=prio)
    for fpath in files[:8]:
        p=fpath['path']
        try: data=raw(full, br, p)
        except Exception: continue
        if len(data)>150000: continue
        safe=re.sub(r'[^A-Za-z0-9_.-]','_',full.replace('/','__'))
        rel=re.sub(r'[^A-Za-z0-9_.-/]','_',p).lstrip('/')
        dest=os.path.join(OUT,safe,rel); os.makedirs(os.path.dirname(dest), exist_ok=True)
        try: open(dest,'wb').write(data)
        except Exception: continue
        recs.append({'repo':full,'path':p,'file':dest,'bytes':len(data)})
    return full, recs, str(len(recs))+' files'
allrecs=[]; errs=[]
with ThreadPoolExecutor(max_workers=6) as ex:
    for full, recs, msg in ex.map(handle, picked):
        allrecs.extend(recs)
        if not recs: errs.append(full)
        if len(allrecs)%100==0 or not recs: print(full, msg, flush=True)
json.dump(allrecs, open(MAN,'w',encoding='utf-8'), ensure_ascii=False)
json.dump(errs, open(ROOT+'/gpt_errors.json','w',encoding='utf-8'), ensure_ascii=False)
print('DONE files',len(allrecs),'repos',len(set(r['repo'] for r in allrecs)),'errors',len(errs), flush=True)
