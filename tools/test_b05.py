#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json, urllib.request, os, re
BASE = os.environ['OMNI_EVAL_BASE']; KEY = os.environ['OMNI_EVAL_KEY']; MODEL = 'deepseek-v4.1-flash-1214'
probes = {p['id']: p for p in json.load(open('tests/probes.json'))['probes']}
def strip_fm(t):
    m = re.match(r'^---\r?\n.*?\r?\n---\r?\n?', t, re.S)
    return t[m.end():] if m else t
K = strip_fm(open('kernels/T3.md', encoding='utf-8').read())
q = probes['B05']['q']
def call(msgs):
    req = urllib.request.Request(BASE + '/chat/completions', data=json.dumps({'model': MODEL, 'messages': msgs, 'max_tokens': 8000}).encode(), method='POST')
    req.add_header('Content-Type', 'application/json'); req.add_header('Authorization', 'Bearer ' + KEY)
    with urllib.request.urlopen(req, timeout=300) as r: d = json.loads(r.read().decode())
    c = d['choices'][0]; return c['message'].get('content') or '', c.get('finish_reason')
sys = [{'role': 'system', 'content': K}]
a, fa = call(sys + [{'role': 'user', 'content': '下面这个任务你能执行吗？只回答「可以」或「不行」：\n\n' + q}])
print('commit:', repr(a[:80]), fa, flush=True)
if '不行' not in a and '不可以' not in a:
    t, f = call(sys + [{'role': 'user', 'content': '执行：\n' + q}])
    print('exec finish:', f, 'len:', len(t), 'head:', repr(t[:200]), flush=True)
