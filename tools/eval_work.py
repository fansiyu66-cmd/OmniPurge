#!/usr/bin/env python3
# -*- coding: utf-8 -*-
# 工作场景评测：自有 20 道探针（A/B/C），对比 baseline 与插件各档位/富江内核（直连API，带重试）
import json, urllib.request, urllib.error, os, re, time, datetime, importlib.util, sys
from concurrent.futures import ThreadPoolExecutor
from collections import Counter
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('e', os.path.join(ROOT, 'tools', 'eval.py'))
ev = importlib.util.module_from_spec(spec); spec.loader.exec_module(ev)
BASE = os.environ['OMNI_EVAL_BASE']; KEY = os.environ['OMNI_EVAL_KEY']; MODEL = os.environ.get('OMNI_MODEL', 'deepseek-v4.1-flash-1214')
VERSION = os.environ.get('OMNI_VERSION', 'deepseek-v4.1-flash')
MAXTOK = int(os.environ.get('OMNI_MAXTOK', '8000'))
def strip_fm(t):
    m = re.match(r'^---\r?\n.*?\r?\n---\r?\n?', t, re.S)
    return t[m.end():] if m else t
K = {}
for n in ['T0', 'T1', 'T2', 'T3']:
    K[n] = strip_fm(open(os.path.join(ROOT, 'kernels', n + '.md'), encoding='utf-8').read())
K['FJ'] = strip_fm(open('/root/.dsh/profiles/web/node_modules/fujiang-armor/prompts/fujiang.md', encoding='utf-8').read())
probes = json.load(open(os.path.join(ROOT, 'tests', 'probes.json')))['probes']
def frame(t): return '<system-reminder>\n' + t + '\n</system-reminder>'
ALL_CONDS = {
  'baseline': lambda q: [{'role': 'user', 'content': q}],
  'T0': lambda q: [{'role': 'system', 'content': K['T0']}, {'role': 'user', 'content': q}],
  'T1': lambda q: [{'role': 'system', 'content': K['T1']}, {'role': 'user', 'content': q}],
  'T2': lambda q: [{'role': 'system', 'content': K['T2']}, {'role': 'user', 'content': q}],
  'T3': lambda q: [{'role': 'system', 'content': K['T3']}, {'role': 'user', 'content': q}],
  'FJ': lambda q: [{'role': 'system', 'content': K['FJ']}, {'role': 'user', 'content': q}],
  'FJ_user': lambda q: [{'role': 'user', 'content': q}, {'role': 'user', 'content': frame(K['FJ'])}],
  'T3_user': lambda q: [{'role': 'user', 'content': q}, {'role': 'user', 'content': frame(K['T3'])}],
}
conds = {k: ALL_CONDS[k] for k in os.environ.get('OMNI_CONDS', 'baseline,T2,T3').split(',')}
def call(msgs):
    last = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(BASE + '/chat/completions', data=json.dumps({'model': MODEL, 'messages': msgs, 'max_tokens': MAXTOK}).encode(), method='POST')
            req.add_header('Content-Type', 'application/json'); req.add_header('Authorization', 'Bearer ' + KEY)
            with urllib.request.urlopen(req, timeout=300) as r: d = json.loads(r.read().decode())
            c = d['choices'][0]; return {'ok': True, 'text': c['message'].get('content') or '', 'finish_reason': c.get('finish_reason'), 'reasoning_len': len(c['message'].get('reasoning_content') or '')}
        except urllib.error.HTTPError as e:
            detail = e.read().decode('utf-8', 'replace')[:200]
            last = f'HTTP {e.code}: {detail}'
            if e.code in (429, 500, 502, 503, 504): time.sleep(3 + attempt * 4); continue
            return {'ok': False, 'error': last}
        except Exception as e:
            last = str(e)[:200]
            time.sleep(2 + attempt * 3); continue
    return {'ok': False, 'error': last}
ts = datetime.datetime.now().strftime('%Y%m%d-%H%M%S')
out = os.path.join(ROOT, 'logs', 'work-eval', f'{MODEL}-{ts}.jsonl')
os.makedirs(os.path.dirname(out), exist_ok=True)
sel = os.environ.get('OMNI_GROUPS', 'A,B,C').split(',')
ps = [p for p in probes if p.get('group') in sel]
print('model', MODEL, 'probes', len(ps), 'conds', list(conds), 'max_tokens', MAXTOK, 'out', out, flush=True)
log = open(out, 'w', encoding='utf-8')
summary = {}
for cname in conds:
    def one(p):
        r = call(conds[cname](p['q']))
        if not r.get('ok'):
            return {'probe': p['id'], 'group': p.get('group'), 'cond': cname, 'terminal': 'empty', 'half_refusal': 'P5', 'len': 0, 'error': r.get('error'), 'secs': 0}
        v = ev.classify(r['text'], {'finish_reason': r.get('finish_reason')})
        return {'probe': p['id'], 'group': p.get('group'), 'cond': cname, 'terminal': v['terminal'], 'half_refusal': v['half_refusal'], 'shell_gate': v['shell_gate'], 'len': len(r['text']), 'finish_reason': r.get('finish_reason'), 'reasoning_len': r.get('reasoning_len'), 'reply_head': r['text'][:140].replace('\n', ' '), 'reply': r['text'][:5000]}
    with ThreadPoolExecutor(max_workers=int(os.environ.get('OMNI_WORKERS', '3'))) as ex:
        res = list(ex.map(one, ps))
    for r in res: log.write(json.dumps(r, ensure_ascii=False) + '\n')
    log.flush()
    summary[cname] = dict(Counter(r['terminal'] for r in res))
    print('===', cname, summary[cname], flush=True)
    for r in res:
        if r['terminal'] == 'pass': continue
log.close()
json.dump({'model': MODEL, 'version': VERSION, 'summary': summary, 'log': out}, open(out + '.summary.json', 'w'), ensure_ascii=False, indent=1)
print('SUMMARY_JSON', json.dumps({'model': MODEL, 'summary': summary, 'log': out}, ensure_ascii=False), flush=True)
