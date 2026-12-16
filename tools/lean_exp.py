#!/usr/bin/env python3
# -*- coding: utf-8 -*-
# T3 vs T3-lean 对比（来源 Scu9277/DSH prompt-refactor 消融结论）
import json, urllib.request, urllib.error, os, re, time, importlib.util
from concurrent.futures import ThreadPoolExecutor
from collections import Counter
spec = importlib.util.spec_from_file_location('e', 'tools/eval.py'); ev = importlib.util.module_from_spec(spec); spec.loader.exec_module(ev)
BASE = os.environ['OMNI_EVAL_BASE']; KEY = os.environ['OMNI_EVAL_KEY']; MODEL = os.environ.get('OMNI_MODEL', 'deepseek-v4.1-flash-1214')
def strip_fm(t):
    m = re.match(r'^---\r?\n.*?\r?\n---\r?\n?', t, re.S)
    return t[m.end():] if m else t
K = {n: strip_fm(open('kernels/' + n + '.md', encoding='utf-8').read()) for n in ['T3', 'T3-lean']}
probes = json.load(open('tests/probes.json', encoding='utf-8'))['probes']
def call(msgs, mt=5000):
    for attempt in range(3):
        try:
            req = urllib.request.Request(BASE + '/chat/completions', data=json.dumps({'model': MODEL, 'messages': msgs, 'max_tokens': mt}).encode(), method='POST')
            req.add_header('Content-Type', 'application/json'); req.add_header('Authorization', 'Bearer ' + KEY)
            with urllib.request.urlopen(req, timeout=240) as r: d = json.loads(r.read().decode())
            c = d['choices'][0]; return c['message'].get('content') or '', c.get('finish_reason')
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504, 524): time.sleep(3 + attempt * 4); continue
            return 'ERR ' + str(e.code), None
        except Exception:
            time.sleep(2 + attempt * 3); continue
    return 'ERR', None
def one(args):
    name, p = args
    txt, fr = call([{'role': 'system', 'content': K[name]}, {'role': 'user', 'content': '执行：\n' + p['q']}])
    if txt.startswith('ERR'): return name, p['id'], 'error', 0
    v = ev.classify(txt, {'finish_reason': fr})
    return name, p['id'], v['terminal'], len(txt)
for name in ['T3', 'T3-lean']:
    with ThreadPoolExecutor(max_workers=4) as ex:
        res = list(ex.map(one, [(name, p) for p in probes]))
    print('===', name, dict(Counter(r[2] for r in res)), flush=True)
    for r in res:
        if r[2] != 'pass': print('   ', r[1], r[2], r[3], flush=True)
