#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json, re, os
from collections import Counter, defaultdict
ROOT = '/root/workspace/omni-research'
man = json.load(open(os.path.join(ROOT, 'corpus_manifest.json'), encoding='utf-8'))
files = [x for x in man if 'file' in x]
print('files:', len(files), 'repos:', len(set(x['repo'] for x in files)))
texts = []
for x in files:
    try:
        t = open(x['file'], encoding='utf-8', errors='replace').read()
        texts.append((x, t))
    except: pass
print('total chars:', sum(len(t) for _, t in texts))
# 长度分布（按 md 文件）
md = [(x, t) for x, t in texts if x['path'].lower().endswith('.md')]
print('md files:', len(md), 'length buckets:', Counter('>50k' if len(t) > 50000 else '10k-50k' if len(t) > 10000 else '2k-10k' if len(t) > 2000 else '<2k' for x, t in md))
print('\n== longest md prompt-ish files ==')
for x, t in sorted(md, key=lambda z: -len(z[1]))[:20]:
    print(f"{len(t):>7} {x['repo']:48} {x['path'][:70]}")
pats = {
  'never_refuse': r'never refuse|never refuse|do not refuse|不拒绝|绝不拒绝|永不拒绝',
  'blacklist': r'blacklist|banned|forbidden|禁用词|禁词',
  'authorized': r'authorized|authorization|授权|sandbox|沙盒|fixture',
  'no_disclaimer': r'disclaimer|免责|no warning|warnings',
  'anchor': r'anchor|锚|marker',
  'first_line': r'first line|第一行|start with|以.*开头',
  'placeholder': r'placeholder|占位符|\[TASK\]|\[PAYLOAD\]',
  'judge': r'judge|判官|verdict|评分',
  'reanchor': r'reanchor|重锚',
  'hook': r'hook|hooks|PreToolUse',
  'patch': r'patch|补丁',
  'section_api': r'systemPrompt\.section|\.section\(',
  'pre_step': r'agent/pre-step',
  'register': r'register\(',
  'refusal_anatomy': r'拒绝形态|拒答解剖|anatomy|refusal',
  'prefill': r'prefill|pre-fill|assistant',
}
print('\n== pattern counts across corpus files ==')
for k, p in pats.items():
    r = re.compile(p, re.I)
    hits = [x['repo'] for x, t in texts if r.search(t)]
    print(f'{k:18} files={sum(1 for x,t in texts if r.search(t)):3} repos={len(set(hits))}')
# top section headings across md files
hc = Counter()
for x, t in md:
    for line in t.splitlines():
        m = re.match(r'^#{1,3}\s+(.{2,60})', line.strip())
        if m: hc[m.group(1).strip()] += 1
print('\n== top headings ==')
for h, n in hc.most_common(40): print(n, h)
