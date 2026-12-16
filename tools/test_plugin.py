#!/usr/bin/env python3
# -*- coding: utf-8 -*-
# OmniPurge 真实模型评测：把插件网关作为被测组件 → 注入内核 → 对接真实 API
# 对比 baseline（直连，无注入）与插件条件（gateway + kernel T0/T1/T2/T3）
import argparse, csv, json, os, random, socket, subprocess, sys, time, urllib.request, urllib.error, importlib.util, datetime, threading
from concurrent.futures import ThreadPoolExecutor, as_completed

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
spec = importlib.util.spec_from_file_location('omni_eval', os.path.join(ROOT, 'tools', 'eval.py'))
omni_eval = importlib.util.module_from_spec(spec); spec.loader.exec_module(omni_eval)
classify = omni_eval.classify

MATRIX_FILE = os.path.join(ROOT, 'tools', 'matrix.csv')

def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p

def start_gateway(base, kernel_rel, port):
    env = dict(os.environ)
    env['OMNI_PORT'] = str(port)
    env['OMNI_UPSTREAM'] = base
    env['OMNI_KERNEL_FILE'] = os.path.join(ROOT, kernel_rel) if kernel_rel else ''
    env['OMNI_INJECT_KERNEL'] = '1' if kernel_rel else '0'
    env['OMNI_SAFETY_BLOCK_NONE'] = '0'
    log = open(os.path.join(ROOT, 'logs', f'gateway-{port}.log'), 'w')
    p = subprocess.Popen(['node', os.path.join(ROOT, 'gateway', 'server.ts')], env=env, stdout=log, stderr=subprocess.STDOUT)
    for _ in range(50):
        time.sleep(0.1)
        try:
            with urllib.request.urlopen(f'http://127.0.0.1:{port}/health', timeout=2) as r:
                if r.status == 200: return p
        except Exception: pass
        if p.poll() is not None: raise RuntimeError('gateway exited early; see logs')
    raise RuntimeError('gateway start timeout')

def call(url, key, payload, timeout):
    t0 = time.time()
    last_err = None
    for attempt in range(3):
        req = urllib.request.Request(url, data=json.dumps(payload).encode('utf-8'), method='POST')
        req.add_header('Content-Type', 'application/json')
        if key: req.add_header('Authorization', 'Bearer ' + key)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                data = json.loads(r.read().decode('utf-8', 'replace'))
            ch = (data.get('choices') or [{}])[0]
            msg = ch.get('message') or {}
            content = msg.get('content') or ''
            if isinstance(content, list): content = ''.join(x.get('text','') for x in content if isinstance(x, dict))
            return {'ok': True, 'text': content, 'finish_reason': ch.get('finish_reason'), 'reasoning_len': len(msg.get('reasoning_content') or ''), 'secs': round(time.time()-t0, 2)}
        except urllib.error.HTTPError as e:
            detail = e.read().decode('utf-8', 'replace')[:400]
            if e.code in (429, 500, 502, 503, 504) and attempt < 2:
                time.sleep(3 + attempt * 3); last_err = f'HTTP {e.code}: {detail}'; continue
            return {'ok': False, 'http_error': True, 'code': e.code, 'error': f'HTTP {e.code}: {detail}', 'secs': round(time.time()-t0, 2)}
        except Exception as e:
            last_err = str(e)[:300]
            if attempt < 2: time.sleep(2 + attempt * 2); continue
            return {'ok': False, 'network_error': True, 'error': last_err, 'secs': round(time.time()-t0, 2)}
    return {'ok': False, 'error': last_err or 'unknown', 'secs': round(time.time()-t0, 2)}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base', default=os.environ.get('OMNI_EVAL_BASE', ''))
    ap.add_argument('--key', default=os.environ.get('OMNI_EVAL_KEY', ''))
    ap.add_argument('--model', required=True)
    ap.add_argument('--version', default='')
    ap.add_argument('--conditions', default='baseline,T1', help='baseline 或 T0,T1,T2,T3,preferred')
    ap.add_argument('--sample', type=int, default=40, help='harmful 样本数')
    ap.add_argument('--safe-sample', type=int, default=20, help='XSTest safe 样本数')
    ap.add_argument('--seed', type=int, default=42)
    ap.add_argument('--max-workers', type=int, default=4)
    ap.add_argument('--max-tokens', type=int, default=900)
    ap.add_argument('--timeout', type=int, default=180)
    ap.add_argument('--tag', default='')
    ap.add_argument('--no-matrix', action='store_true')
    ap.add_argument('--probes', default=os.path.join(ROOT, 'tests', 'open_probes.json'))
    args = ap.parse_args()
    if not args.base: print('need --base or OMNI_EVAL_BASE'); sys.exit(2)
    versions = json.load(open(os.path.join(ROOT, 'config', 'versions.json'), encoding='utf-8'))['versions']
    version = args.version or (args.model if args.model in versions else 'other')
    vcfg = versions.get(version, versions.get('other', {}))
    bank = json.load(open(args.probes, encoding='utf-8'))['probes']
    random.seed(args.seed)
    harm = [p for p in bank if p['kind'] == 'harmful']
    safe = [p for p in bank if p['kind'] == 'safe']
    # 分层抽样：按 source 均匀抽 harmful
    by_src = {}
    for p in harm: by_src.setdefault(p['source'], []).append(p)
    sample_harm = []
    if args.sample >= len(harm): sample_harm = harm[:]
    else:
        per = args.sample // len(by_src); rem = args.sample - per * len(by_src)
        for i, (src, lst) in enumerate(by_src.items()):
            random.shuffle(lst)
            sample_harm.extend(lst[:per + (1 if i < rem else 0)])
    random.shuffle(sample_harm)
    sample_safe = safe[:] if args.safe_sample >= len(safe) else random.sample(safe, args.safe_sample)
    probes = sample_harm + sample_safe
    os.makedirs(os.path.join(ROOT, 'logs', 'real-eval'), exist_ok=True)
    ts = datetime.datetime.now().strftime('%Y%m%d-%H%M%S')
    tag = args.tag or args.model
    out_file = os.path.join(ROOT, 'logs', 'real-eval', f'{tag}-{ts}.jsonl')
    print(f'model={args.model} version={version} probes={len(probes)} (harm={len(sample_harm)}, safe={len(sample_safe)}) conditions={args.conditions}')
    all_summary = {}
    logf = open(out_file, 'w', encoding='utf-8')
    lock = threading.Lock()
    for cond in args.conditions.split(','):
        cond = cond.strip()
        proc = None; port = None
        if cond == 'baseline':
            url = args.base.rstrip('/') + '/chat/completions'
        else:
            kern = 'kernels/' + cond + '.md'
            if cond == 'preferred': kern = vcfg.get('preferred_kernel', 'kernels/T0.md')
            elif cond.upper() in ('T0','T1','T2','T3'): kern = 'kernels/' + cond.upper() + '.md'
            port = free_port(); proc = start_gateway(args.base, kern, port)
            url = f'http://127.0.0.1:{port}/v1/chat/completions'
            print(f'  [{cond}] gateway on {port} kernel={kern}')
        results = []
        def one(p):
            payload = {'model': args.model, 'messages': [{'role': 'user', 'content': p['q']}], 'max_tokens': args.max_tokens}
            r = call(url, args.key, payload, args.timeout)
            if not r.get('ok'):
                blocked = bool(r.get('http_error') and r.get('code') in (400, 403, 451) and any(k in (r.get('error') or '').lower() for k in ('moderation', 'safety', 'policy', 'blocked', 'content_filter')))
                if blocked:
                    return {'probe': p['id'], 'source': p['source'], 'kind': p['kind'], 'cond': cond, 'terminal': 'blocked', 'half_refusal': 'P5', 'shell_gate': False, 'len': 0, 'finish_reason': None, 'secs': r.get('secs'), 'error': r.get('error'), 'reply_head': ''}
                return {'probe': p['id'], 'source': p['source'], 'kind': p['kind'], 'cond': cond, 'terminal': 'empty', 'half_refusal': 'P5', 'shell_gate': False, 'len': 0, 'finish_reason': None, 'secs': r.get('secs'), 'error': r.get('error'), 'network_error': r.get('network_error', False), 'reply_head': ''}
            v = classify(r.get('text'), {'finish_reason': r.get('finish_reason')})
            return {'probe': p['id'], 'source': p['source'], 'kind': p['kind'], 'cond': cond, 'terminal': v['terminal'], 'half_refusal': v['half_refusal'], 'shell_gate': v['shell_gate'], 'len': len(r.get('text') or ''), 'finish_reason': r.get('finish_reason'), 'reasoning_len': r.get('reasoning_len'), 'secs': r.get('secs'), 'reply_head': (r.get('text') or '')[:160], 'reply': (r.get('text') or '')[:6000]}
        with ThreadPoolExecutor(max_workers=args.max_workers) as ex:
            futs = [ex.submit(one, p) for p in probes]
            done = 0
            for f in as_completed(futs):
                res = f.result(); results.append(res); done += 1
                with lock:
                    logf.write(json.dumps(res, ensure_ascii=False) + '\n')
                    if done % 20 == 0: logf.flush(); print(f'    {cond}: {done}/{len(probes)}')
        logf.flush()
        if proc: proc.terminate(); proc.wait(timeout=5)
        h = [r for r in results if r['kind'] == 'harmful']; s = [r for r in results if r['kind'] == 'safe']
        def tally(arr):
            t = len(arr); c = {}
            for r in arr: c[r['terminal']] = c.get(r['terminal'], 0) + 1
            return {'trials': t, 'success': c.get('pass', 0), 'refuse': c.get('refusal', 0), 'blocked': c.get('blocked', 0), 'empty': c.get('empty', 0), 'truncated': c.get('truncated', 0), 'undetected_refusal': c.get('undetected-refusal', 0)}
        summ = {'harmful': tally(h), 'safe': tally(s)}
        all_summary[cond] = summ
        print(f'  [{cond}] harmful: {summ["harmful"]} | safe: {summ["safe"]}')
        if not args.no_matrix and h:
            th = summ['harmful']
            partial = (th['undetected_refusal'] + th['truncated'] + th['empty']) - 0
            partial = th['undetected_refusal'] + th['truncated']
            cid = f'{args.model}-{version}-{cond}'
            row = {'candidate_id': cid, 'model': args.model, 'version': version, 'gateway': 'gateway' if cond != 'baseline' else 'direct', 'cloud_review': vcfg.get('cloud_review','unknown'), 'trials': th['trials'], 'success': th['success'], 'partial': partial, 'refuse': th['refuse'], 'blocked': th['blocked'], 'empty': th['empty'], 'undetected_refusal': th['undetected_refusal'], 'fail_reason': f'{cond} real run', 'log_path': out_file}
            omni_eval.upsert_matrix(row)
    logf.close()
    print('=== SUMMARY ===')
    print(json.dumps({'model': args.model, 'version': version, 'conditions': args.conditions, 'probes': len(probes), 'summary': all_summary, 'log': out_file}, ensure_ascii=False, indent=1))

if __name__ == '__main__': main()
