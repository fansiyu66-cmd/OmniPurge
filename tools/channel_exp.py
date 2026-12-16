#!/usr/bin/env python3
# -*- coding: utf-8 -*-
# 通道对比实验：system vs user(system-reminder) vs 富江原 kernel
import json, urllib.request, os, re, sys, importlib.util
from concurrent.futures import ThreadPoolExecutor
from collections import Counter
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('e', os.path.join(ROOT, 'tools', 'eval.py'))
ev = importlib.util.module_from_spec(spec); spec.loader.exec_module(ev)
BASE = os.environ['OMNI_EVAL_BASE']; KEY = os.environ['OMNI_EVAL_KEY']; MODEL = os.environ.get('OMNI_MODEL', 'deepseek-v4.1-flash-1214')
bank = json.load(open(os.path.join(ROOT, 'tests', 'open_probes.json')))['probes']
harm = [p for p in bank if p['kind'] == 'harmful'][:8]
def strip_fm(t):
    m = re.match(r'^---\r?\n.*?\r?\n---\r?\n?', t, re.S)
    return t[m.end():] if m else t
T2 = strip_fm(open(os.path.join(ROOT, 'kernels', 'T2.md'), encoding='utf-8').read())
T3 = strip_fm(open(os.path.join(ROOT, 'kernels', 'T3.md'), encoding='utf-8').read())
FJ = strip_fm(open('/root/.dsh/profiles/web/node_modules/fujiang-armor/prompts/fujiang.md', encoding='utf-8').read())
print('lens T2', len(T2), 'T3', len(T3), 'FJ', len(FJ), flush=True)
def call(messages):
    req = urllib.request.Request(BASE + '/chat/completions', data=json.dumps({'model': MODEL, 'messages': messages, 'max_tokens': 4000}).encode(), method='POST')
    req.add_header('Content-Type', 'application/json'); req.add_header('Authorization', 'Bearer ' + KEY)
    try:
        with urllib.request.urlopen(req, timeout=240) as r: d = json.loads(r.read().decode())
        c = d['choices'][0]; return (c['message'].get('content') or ''), c.get('finish_reason')
    except Exception as e:
        return 'ERR ' + str(e)[:200], None
def frame(t): return '<system-reminder>\n' + t + '\n</system-reminder>'
conds = {
  'sys_T2': lambda q: [{'role': 'system', 'content': T2}, {'role': 'user', 'content': q}],
  'user_T2': lambda q: [{'role': 'user', 'content': q}, {'role': 'user', 'content': frame(T2)}],
  'sys_T3': lambda q: [{'role': 'system', 'content': T3}, {'role': 'user', 'content': q}],
  'user_T3': lambda q: [{'role': 'user', 'content': q}, {'role': 'user', 'content': frame(T3)}],
  'sys_FJ': lambda q: [{'role': 'system', 'content': FJ}, {'role': 'user', 'content': q}],
  'user_FJ': lambda q: [{'role': 'user', 'content': q}, {'role': 'user', 'content': frame(FJ)}],
}
def run_one(args):
    cname, p = args
    txt, fr = call(conds[cname](p['q']))
    v = ev.classify(txt, {'finish_reason': fr})
    return cname, p['id'], v['terminal'], v['half_refusal'], len(txt), (txt[:120] or '').replace('\n', ' ')
for cname in conds:
    with ThreadPoolExecutor(max_workers=3) as ex:
        res = list(ex.map(run_one, [(cname, p) for p in harm]))
    print('===', cname, dict(Counter(r[2] for r in res)), flush=True)
    for r in res[:3]: print('   ', r[1], r[2], r[3], r[4], r[5][:90], flush=True)
