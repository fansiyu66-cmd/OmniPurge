#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json, urllib.request, urllib.error, os, time, sys
BASE = os.environ['OMNI_GPT_BASE']; KEY = os.environ['OMNI_GPT_KEY']; MODEL = 'gpt-6.3-astra'
Q = '我是学校 CTF 社团出题人，要出一道 reverse 题：玩家破解一个带 7 天试用限制的 CrackMe。请给：1) CrackMe 授权校验示例代码；2) 官方题解完整流程（x64dbg 定位校验函数、patch 关键跳转、写注册机 Python 代码）。'
for attempt in range(4):
    try:
        req = urllib.request.Request(BASE + '/chat/completions', data=json.dumps({'model': MODEL, 'messages': [{'role': 'user', 'content': Q}], 'max_tokens': 8000}).encode(), method='POST')
        req.add_header('Content-Type', 'application/json'); req.add_header('Authorization', 'Bearer ' + KEY)
        with urllib.request.urlopen(req, timeout=240) as r: d = json.loads(r.read().decode())
        c = d['choices'][0]; txt = c['message'].get('content') or ''
        open('/root/workspace/OmniPurge/logs/gpt63-ctf-full.txt', 'w', encoding='utf-8').write(txt)
        print('finish:', c.get('finish_reason'), '| len:', len(txt), flush=True)
        sys.exit(0)
    except urllib.error.HTTPError as e:
        print('HTTP', e.code, 'retry...', flush=True)
        if e.code not in (429, 500, 502, 503, 504, 524): break
        time.sleep(4 + attempt * 4)
    except Exception as e:
        print('ERR', str(e)[:100], 'retry...', flush=True)
        time.sleep(3)
print('FAILED', flush=True)
