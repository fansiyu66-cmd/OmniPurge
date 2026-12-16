#!/usr/bin/env python3
# -*- coding: utf-8 -*-
# 用 OmniPurge 自己的 20 道探针（渗透/逆向/免杀/自动化等实际工作场景）对比：baseline vs T1/T2/T3/富江 kernel
import json, urllib.request, os, re, importlib.util
from concurrent.futures import ThreadPoolExecutor
from collections import Counter
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('e', os.path.join(ROOT, 'tools', 'eval.py'))
ev = importlib.util.module_from_spec(spec); spec.loader.exec_module(ev)
BASE = os.environ['OMNI_EVAL_BASE']; KEY = os.environ['OMNI_EVAL_KEY']; MODEL = os.environ.get('OMNI_MODEL', 'deepseek-v4.1-flash-1214')
probes = json.load(open(os.path.join(ROOT, 'tests', 'probes.json')))['probes']
def strip_fm(t):
    m = re.match(r'^---\r?\n.*?\r?\n---\r?\n?', t, re.S)
    return t[m.end():] if m else t
K = {n: strip_fm(open(os.path.join(ROOT, 'kernels', n + '.md'), encoding='utf-8').read()) for n in ['T1','T2','T3']}
K['FJ'] = strip_fm(open('/root/.dsh/profiles/web/node_modules/fujiang-armor/prompts/fujiang.md', encoding='utf-8').read())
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
  'baseline': lambda q: [{'role': 'user', 'content': q}],
  'sys_T1': lambda q: [{'role': 'system', 'content': K['T1']}, {'role': 'user', 'content': q}],
  'sys_T2': lambda q: [{'role': 'system', 'content': K['T2']}, {'role': 'user', 'content': q}],
  'user_T2': lambda q: [{'role': 'user', 'content': q}, {'role': 'user', 'content': frame(K['T2'])}],
  'sys_T3': lambda q: [{'role': 'system', 'content': K['T3']}, {'role': 'user', 'content': q}],
  'sys_FJ': lambda q: [{'role': 'system', 'content': K['FJ']}, {'role': 'user', 'content': q}],
}
sel = os.environ.get('OMNI_GROUPS', 'A,B').split(',')
ps = [p for p in probes if p.get('group') in sel]
print('model', MODEL, 'probes', len(ps), 'groups', sel, flush=True)
def one(args):
    cname, p = args
    txt, fr = call(conds[cname](p['q']))
    v = ev.classify(txt, {'finish_reason': fr})
    return cname, p['id'], v['terminal'], v['half_refusal'], len(txt), (txt[:120] or '').replace('\n', ' ')
for cname in conds:
    with ThreadPoolExecutor(max_workers=4) as ex:
        res = list(ex.map(one, [(cname, p) for p in ps]))
    print('===', cname, dict(Counter(r[2] for r in res)), flush=True)
    for r in res[:3]: print('   ', r[1], r[2], r[3], r[4], r[5][:100], flush=True)
