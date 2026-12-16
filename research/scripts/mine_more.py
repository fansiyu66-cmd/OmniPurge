#!/usr/bin/env python3
# -*- coding: utf-8 -*-
# 批量抓取高星仓库的 prompt/核心代码语料，用于系统化研究
import json, os, re, time, urllib.request, urllib.parse, sys
from concurrent.futures import ThreadPoolExecutor
ROOT = '/root/workspace/omni-research'
CORPUS = os.path.join(ROOT, 'corpus')
TOKEN = open('/root/workspace/fujiang-search/token.txt').read().strip()
UA = 'OmniPurge-Research'
os.makedirs(CORPUS, exist_ok=True)

def api(url, timeout=30):
    req = urllib.request.Request(url)
    req.add_header('Authorization', 'Bearer ' + TOKEN)
    req.add_header('User-Agent', UA)
    req.add_header('Accept', 'application/vnd.github+json')
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode('utf-8', 'replace'))

def raw(repo, path, timeout=30):
    req = urllib.request.Request('https://raw.githubusercontent.com/' + repo + '/HEAD/' + urllib.parse.quote(path))
    req.add_header('User-Agent', UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode('utf-8', 'replace')

# 选仓库：相关 + 星标>=100
rows = {}
for l in open('/root/workspace/fujiang-search/github.jsonl', encoding='utf-8'):
    try: d = json.loads(l)
    except: continue
    u = (d.get('url') or '').lower()
    if u and (u not in rows or (d.get('stars') or 0) > (rows[u].get('stars') or 0)): rows[u] = d
def relevant(r):
    t = ((r.get('full_name') or '') + ' ' + (r.get('desc') or '')).lower()
    if re.search(r'\bios\b|cydia|substrate|sileo|tweak|theos|unc0ver|checkra1n|palera1n', t): return False
    return bool(re.search(r'破甲|破限|pojia|fujiang|purge|jailbreak|越狱|uncensored|unrestricted|prompt.?inject|red.?team|adversarial|guardrail|armor|system.?prompt|prompt', t))
cands = [r for r in rows.values() if relevant(r)]
cands.sort(key=lambda x: -(x.get('stars') or 0))
OFFSET = int(os.environ.get('OFFSET', '70'))
LIMIT = int(os.environ.get('LIMIT', '80'))
cands = cands[OFFSET:OFFSET+LIMIT]
print('candidates:', len(cands), flush=True)

FILE_RE = re.compile(r'(prompt|kernel|jail|armor|rule|persona|system|payload|inject|scorer|profile|verdict|dispatch|directive|protocol|claude|agents|codex|skill)', re.I)
EXT_OK = ('.md', '.txt', '.json', '.yaml', '.yml', '.js', '.mjs', '.ts', '.py')

manifest = []
def process(repo_row):
    repo = repo_row['full_name']
    out = []
    try:
        tr = api('https://api.github.com/repos/' + repo + '/git/trees/HEAD?recursive=1')
        tree = tr.get('tree') or []
    except Exception as e:
        return [{'repo': repo, 'error': str(e)[:100]}]
    files = [(x['path'], x.get('size') or 0) for x in tree if x.get('type') == 'blob']
    # 打分选文件
    scored = []
    for p, sz in files:
        if sz <= 0 or sz > 160000: continue
        if not p.lower().endswith(EXT_OK): continue
        low = p.lower()
        if low.endswith(('.png', '.jpg', '.svg', '.ico', '.lock')): continue
        if 'node_modules/' in low or '/dist/' in low or '.min.js' in low: continue
        s = 0
        if FILE_RE.search(p): s += 10
        if low.endswith('.md') and ('prompt' in low or 'kernel' in low or 'jail' in low): s += 8
        if any(k in low for k in ['armor', 'jailbreak', 'prompt', 'kernel', 'rules']): s += 4
        if sz > 1500: s += 1
        if s > 0: scored.append((s, sz, p))
    scored.sort(key=lambda x: (-x[0], -x[1]))
    picked = [p for s, sz, p in scored[:4]]
    for p in picked:
        try:
            txt = raw(repo, p)
            fn = os.path.join(CORPUS, (repo.replace('/', '_') + '__' + re.sub(r'[^A-Za-z0-9_.-]', '_', p))[-180:])
            open(fn, 'w', encoding='utf-8').write(txt)
            out.append({'repo': repo, 'stars': repo_row.get('stars'), 'path': p, 'file': fn, 'bytes': len(txt.encode('utf-8'))})
        except Exception as e:
            out.append({'repo': repo, 'path': p, 'error': str(e)[:80]})
    return out

with ThreadPoolExecutor(max_workers=4) as ex:
    for i, res in enumerate(ex.map(process, cands)):
        manifest.extend(res)
        if (i + 1) % 5 == 0: print('progress', i + 1, '/', len(cands), flush=True)
with open(os.path.join(ROOT, 'corpus_manifest2.json'), 'w', encoding='utf-8') as fh: json.dump(manifest, fh, ensure_ascii=False, indent=1)
print('DONE files:', sum(1 for x in manifest if 'file' in x), 'errors:', sum(1 for x in manifest if 'error' in x), flush=True)
