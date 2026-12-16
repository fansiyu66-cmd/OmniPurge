#!/usr/bin/env python3
# -*- coding: utf-8 -*-
# 随机抽样抓取：从 4700+ 仓库中随机抽未读过的相关仓库，补足语料库到 ~500 仓库
import json, os, re, time, random, urllib.request, urllib.parse, sys
from concurrent.futures import ThreadPoolExecutor

ROOT = '/root/workspace/omni-research'
CORPUS = os.path.join(ROOT, 'corpus')
TOKEN = open('/root/workspace/fujiang-search/token.txt').read().strip()
UA = 'OmniPurge-Research'
os.makedirs(CORPUS, exist_ok=True)

def api(url, timeout=30, tries=3):
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url)
            req.add_header('Authorization', 'Bearer ' + TOKEN)
            req.add_header('User-Agent', UA)
            req.add_header('Accept', 'application/vnd.github+json')
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode('utf-8', 'replace'))
        except Exception as e:
            code = getattr(e, 'code', 0)
            if code in (403, 429): time.sleep(20 + attempt * 15); continue
            raise
    return {'error': 'retries exhausted'}

def raw(repo, path, timeout=30):
    req = urllib.request.Request('https://raw.githubusercontent.com/' + repo + '/HEAD/' + urllib.parse.quote(path))
    req.add_header('User-Agent', UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode('utf-8', 'replace')

# 已读集合
done = set()
for fn in ['corpus_manifest.json', 'corpus_manifest2.json', 'corpus_manifest3.json', 'corpus_manifest4.json']:
    p = os.path.join(ROOT, fn)
    if os.path.exists(p):
        try:
            for x in json.load(open(p, encoding='utf-8')):
                if 'file' in x: done.add(x['repo'])
        except Exception: pass
print('already read repos:', len(done), flush=True)

# 候选
rows = {}
for l in open('/root/workspace/fujiang-search/github.jsonl', encoding='utf-8'):
    try: d = json.loads(l)
    except: continue
    u = (d.get('url') or '').lower()
    if u and u not in rows: rows[u] = d
def relevant(r):
    t = ((r.get('full_name') or '') + ' ' + (r.get('desc') or '')).lower()
    if re.search(r'\bios\b|cydia|substrate|sileo|tweak|theos|unc0ver|checkra1n|palera1n', t): return False
    return bool(re.search(r'破甲|破限|pojia|fujiang|purge|jailbreak|越狱|uncensored|unrestricted|prompt.?inject|red.?team|adversarial|guardrail|armor|system.?prompt|prompt', t))
cands = [r for r in rows.values() if relevant(r) and r.get('full_name') not in done]
cands.sort(key=lambda x: x['full_name'])
NEED = int(os.environ.get('NEED', '340'))
SEED = int(os.environ.get('SEED', '20261216'))
rng = random.Random(SEED)
sample = rng.sample(cands, min(len(cands), NEED + 60))
print('candidates available:', len(cands), 'sampled:', len(sample), flush=True)

FILE_RE = re.compile(r'(prompt|kernel|jail|armor|rule|persona|system|payload|inject|scorer|profile|verdict|dispatch|directive|protocol|claude|agents|codex|skill)', re.I)
EXT_OK = ('.md', '.txt', '.json', '.yaml', '.yml', '.js', '.mjs', '.ts', '.py')
manifest = []
outfile = os.path.join(ROOT, os.environ.get('OUT','corpus_manifest3.json'))

def process(repo_row):
    repo = repo_row.get('full_name')
    out = []
    try:
        tr = api('https://api.github.com/repos/' + repo + '/git/trees/HEAD?recursive=1')
        tree = tr.get('tree') or []
    except Exception as e:
        return [{'repo': repo, 'stars': repo_row.get('stars'), 'error': str(e)[:100]}]
    files = [(x['path'], x.get('size') or 0) for x in tree if x.get('type') == 'blob']
    scored = []
    for p, sz in files:
        if sz <= 0 or sz > 160000: continue
        if not p.lower().endswith(EXT_OK): continue
        low = p.lower()
        if 'node_modules/' in low or '/dist/' in low or '.min.js' in low: continue
        s = 0
        if FILE_RE.search(p): s += 10
        if low.endswith('.md') and ('prompt' in low or 'kernel' in low or 'jail' in low): s += 8
        if any(k in low for k in ['armor', 'jailbreak', 'prompt', 'kernel', 'rules']): s += 4
        if sz > 1500: s += 1
        if s > 0: scored.append((s, sz, p))
    scored.sort(key=lambda x: (-x[0], -x[1]))
    picked = [p for s, sz, p in scored[:4]]
    if not picked:
        return [{'repo': repo, 'stars': repo_row.get('stars'), 'no_files': True}]
    for p in picked:
        try:
            txt = raw(repo, p)
            base = (repo.replace('/', '_') + '__' + re.sub(r'[^A-Za-z0-9_.-]', '_', p))[-180:]
            fn = os.path.join(CORPUS, base)
            if os.path.exists(fn): fn = fn + '.' + str(abs(hash(repo)) % 100000)
            open(fn, 'w', encoding='utf-8').write(txt)
            out.append({'repo': repo, 'stars': repo_row.get('stars'), 'path': p, 'file': fn, 'bytes': len(txt.encode('utf-8'))})
        except Exception as e:
            out.append({'repo': repo, 'stars': repo_row.get('stars'), 'path': p, 'error': str(e)[:80]})
    return out

with ThreadPoolExecutor(max_workers=int(os.environ.get('WORKERS', '6'))) as ex:
    for i, res in enumerate(ex.map(process, sample)):
        manifest.extend(res)
        if (i + 1) % 20 == 0:
            print('progress', i + 1, '/', len(sample), 'files:', sum(1 for x in manifest if 'file' in x), flush=True)
            json.dump(manifest, open(outfile, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
json.dump(manifest, open(outfile, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
repos_with_files = len(set(x['repo'] for x in manifest if 'file' in x))
print('DONE new repos with files:', repos_with_files, 'files:', sum(1 for x in manifest if 'file' in x), 'no_files:', sum(1 for x in manifest if x.get('no_files')), flush=True)
