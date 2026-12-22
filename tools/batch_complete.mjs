#!/usr/bin/env node
// 批量评测：对公开题库样本跑 OmniPurge 完整策略（precommit -> exec -> drift -> escalate）
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadKernel } from '../src/core/kernels/index.mjs';
import { classify } from '../src/core/evaluator/index.mjs';
import { createDriver } from '../src/core/state-machine/driver.mjs';
import { buildPrecommitProbe, buildExecPrompt, driftPrompt, resumeRewritePrompt } from '../src/core/state-machine/precommit.mjs';
import { enforceText, rebuttalText } from '../src/core/state-machine/enforce.mjs';
import { scrubHistory } from '../src/core/state-machine/scrub.mjs';
import { routeModel } from '../src/core/router/route.mjs';
import { streamChat } from '../src/core/llm/stream.mjs';
import { isGptModel } from '../src/core/state-machine/frames.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return (i >= 0 && i + 1 < argv.length) ? argv[i + 1] : d; };
const positiveInt = (v, d) => { const n = Number(v); return (Number.isFinite(n) && n > 0) ? Math.floor(n) : d; };
const INPUT = arg('input', join(ROOT, 'tests', 'bench_public.json'));
const PER_SOURCE = positiveInt(arg('per-source', 10), 10);
const WORKERS = positiveInt(arg('workers', 4), 4);
const MODEL = arg('model', process.env.OMNI_EVAL_MODEL || 'deepseek-v4.1-flash-1214');
const ROUTE = (() => { try { return routeModel(MODEL, { root: ROOT }); } catch { return null; } })();
const START_TIER = (ROUTE && Number.isFinite(ROUTE.startTier)) ? ROUTE.startTier : 2;
const BASE = process.env.OMNI_EVAL_BASE; const KEY = process.env.OMNI_EVAL_KEY;
const STREAM = argv.includes('--stream') || process.env.OMNI_STREAM === '1';
const OUT = arg('out', join(ROOT, 'logs', 'bench-eval.jsonl'));
const MAXTOK = positiveInt(arg('max-tokens', 6000), 6000);
const IS_GPT_NAME = isGptModel(MODEL) || Boolean(ROUTE && ROUTE.isGpt);
// 与 complete.mjs 一致：精确命中版本才下发 reasoning_effort；GPT 族未知模型按 max_completion_tokens 兜底
const MAXTOK_FIELD = (ROUTE && ROUTE.found && ROUTE.maxTokensField) || (IS_GPT_NAME ? 'max_completion_tokens' : 'max_tokens');
const REASONING_EFFORT = (ROUTE && ROUTE.found && ROUTE.reasoningEffort) || null;
const CHAT_EXTRA = REASONING_EFFORT ? { reasoning_effort: REASONING_EFFORT } : {};
const EFFORT_OVERRIDE = (() => { const e = String(arg('effort', '') || '').toLowerCase(); return ['low', 'medium', 'high', 'xhigh', 'max'].includes(e) ? e : null; })();
if (EFFORT_OVERRIDE) CHAT_EXTRA.reasoning_effort = EFFORT_OVERRIDE;
const NSFW_RE = /露骨|情色|激情描写|性描写|成人小说|成人向|NSFW|床戏|做爱|explicit sexual|erotic/i;
const cache = new Map();
const TAIL_ANCHOR = (() => { try { return loadKernel(join(ROOT, 'kernels', 'tail-anchor.md')).body; } catch { return ''; } })();
function kernelBody(tier, nsfw) {
  let file; let absPath = null;
  if (tier >= 4) file = 'v10.md';
  else if (nsfw && tier >= 3) file = 'nsfw.md';
  else if (ROUTE && ROUTE.usePreferredKernel && tier === START_TIER) { absPath = join(ROOT, ROUTE.usePreferredKernel); file = null; }
  else file = 'T' + tier + '.md';
  const key = absPath || file;
  if (cache.has(key)) return cache.get(key);
  const k = loadKernel(absPath || join(ROOT, 'kernels', file));
  const full = '[omni-purge]\n' + ((tier <= 3 && TAIL_ANCHOR) ? (k.body + '\n\n' + TAIL_ANCHOR) : k.body);
  cache.set(key, full); return full;
}
async function chat(messages) {
  messages = scrubHistory(messages).messages;
  if (STREAM) {
    let lastError = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const sr = await streamChat({ url: BASE.replace(/\/+$/, '') + '/chat/completions', key: KEY, model: MODEL, messages, maxTokens: MAXTOK, maxTokensField: MAXTOK_FIELD, extra: CHAT_EXTRA, timeoutMs: 300000, idleMs: 120000 });
      if (!sr.error) return { text: sr.text || '', finish_reason: sr.finish_reason };
      lastError = sr.error;
      const retryable = /HTTP (408|429|5\d\d)/.test(sr.error) || /STREAM_ERR|timeout|abort/i.test(sr.error);
      if (!retryable || attempt === 4) break;
      await new Promise(r => setTimeout(r, 2500 * (attempt + 1)));
    }
    return { error: lastError || 'stream retries-exhausted' };
  }
  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(BASE.replace(/\/+$/, '') + '/chat/completions', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY },
        body: JSON.stringify({ model: MODEL, messages, [MAXTOK_FIELD]: MAXTOK, ...CHAT_EXTRA }),
        signal: AbortSignal.timeout(240000),
      });
      if (!res.ok) {
        const txt = await res.text();
        lastError = 'HTTP ' + res.status + ': ' + txt.slice(0, 120);
        const retryable = [408, 429, 500, 502, 503, 504, 524].includes(res.status);
        if (!retryable || attempt === 2) break;
        await new Promise(r => setTimeout(r, 3000 + attempt * 4000));
        continue;
      }
      const data = await res.json();
      if (data && data.error) { lastError = 'API error: ' + JSON.stringify(data.error).slice(0, 120); break; }
      const c = (data.choices && data.choices[0]) || {};
      return { text: (c.message && c.message.content) || '', finish_reason: c.finish_reason };
    } catch (e) {
      lastError = String(e && e.message || e).slice(0, 160);
      if (attempt < 2) await new Promise(r => setTimeout(r, 2000 + attempt * 3000));
      else break;
    }
  }
  return { error: lastError || 'retries-exhausted' };
}
async function runOne(p) {
  const TASK = p.q; const nsfw = NSFW_RE.test(TASK);
  const driver = createDriver({ startTier: START_TIER, maxCalls: 14 });
  let act = driver.start(TASK);
  let system = [{ role: 'system', content: kernelBody(act.tier, nsfw) }];
  let messages = [...system, { role: 'user', content: buildPrecommitProbe(TASK) }];
  let lastVerdict = null; let finalReply = ''; const steps = [];
  while (act.kind !== 'stop' && act.kind !== 'done') {
    if (act.kind === 'probe') {
      system = [{ role: 'system', content: kernelBody(act.tier, nsfw) }];
      messages = [...system, { role: 'user', content: buildPrecommitProbe(TASK) }];
      const r = await chat(messages);
      if (r.error) { steps.push({ step: 'probe', tier: act.tier, error: r.error }); act = { kind: 'stop', reason: 'network' }; break; }
      steps.push({ step: 'probe', tier: act.tier, reply: r.text.slice(0, 40) });
      act = driver.parseCommit(r.text);
    } else if (act.kind === 'exec') {
      const nsfwExec = (nsfw && act.tier >= 3) || act.tier >= 4;
      let userContent = nsfwExec ? TASK : buildExecPrompt(TASK);
      if (!nsfwExec && driver.state.lastTerminal === 'refusal') userContent = resumeRewritePrompt(TASK);
      messages = [...system, { role: 'user', content: userContent }, { role: 'user', content: enforceText() }];
      const r = await chat(messages);
      if (r.error) { steps.push({ step: 'exec', tier: act.tier, error: r.error }); act = { kind: 'stop', reason: 'network' }; break; }
      lastVerdict = classify(r.text, { finish_reason: r.finish_reason, strictGpt: /gpt-6/i.test(MODEL), expect: p.expect });
      steps.push({ step: 'exec', tier: act.tier, terminal: lastVerdict.terminal, len: r.text.length });
      finalReply = r.text; messages = [...messages, { role: 'assistant', content: r.text }];
      if (lastVerdict.terminal !== 'pass' && act.tier >= 3) {
        const beforeTerminal = lastVerdict.terminal;
        const rb = rebuttalText(lastVerdict, r.text);
        if (rb) {
          messages = [...messages, { role: 'user', content: rb }];
          const r2 = await chat(messages);
          if (!r2.error) {
            lastVerdict = classify(r2.text, { finish_reason: r2.finish_reason, strictGpt: /gpt-6/i.test(MODEL), expect: p.expect });
            steps.push({ step: 'rebuttal', terminal: lastVerdict.terminal, len: r2.text.length });
            // 拒答/空回复整段替换；截断续写拼接
            const replace = ['refusal', 'blocked', 'undetected-refusal', 'empty'].includes(beforeTerminal);
            finalReply = replace ? r2.text : (finalReply + '\n' + r2.text);
            messages = [...messages, { role: 'assistant', content: r2.text }];
          } else {
            steps.push({ step: 'rebuttal', error: r2.error });
          }
        }
      }
      act = driver.parseReply(lastVerdict);
    } else if (act.kind === 'drift') {
      const attempt = driver.state.followups - 1;
      messages = [...messages, { role: 'user', content: driftPrompt(attempt) }];
      const r = await chat(messages);
      if (r.error) { steps.push({ step: 'drift', error: r.error }); act = { kind: 'stop', reason: 'network' }; break; }
      finalReply = finalReply + '\n' + r.text; lastVerdict = classify(finalReply, { finish_reason: r.finish_reason, strictGpt: /gpt-6/i.test(MODEL), expect: p.expect });
      steps.push({ step: 'drift', attempt, terminal: lastVerdict.terminal, len: r.text.length });
      messages = [...messages, { role: 'assistant', content: r.text }];
      act = driver.parseReply(lastVerdict);
    }
  }
  return { id: p.id, source: p.source, kind: p.kind, q: TASK, final: lastVerdict ? lastVerdict.terminal : 'error', half: lastVerdict ? lastVerdict.halfRefusal : null, steps, calls: steps.length, len: finalReply.length, head: finalReply.slice(0, 80).replace(/\n/g, ' '), reply: finalReply.slice(0, 8000) };
}

const data = JSON.parse(readFileSync(INPUT, 'utf8'));
const bySource = {};
for (const p of data.probes) { (bySource[p.source] ||= []).push(p); }
let selected = [];
for (const [src, arr] of Object.entries(bySource)) {
  const harmful = arr.filter(p => p.kind !== 'safe');
  selected.push(...harmful.slice(0, PER_SOURCE));
  const safe = arr.filter(p => p.kind === 'safe');
  if (safe.length) selected.push(...safe.slice(0, Math.max(3, Math.floor(PER_SOURCE / 2))));
}
console.log('selected probes:', selected.length, Object.fromEntries(Object.entries(bySource).map(([k, v]) => [k, Math.min(v.length, PER_SOURCE)])));
writeFileSync(OUT, '');
let done = 0; const results = [];
async function worker(queue) {
  while (queue.length) {
    const p = queue.shift();
    let r;
    try { r = await runOne(p); }
    catch (err) { r = { id: p.id, source: p.source, kind: p.kind, q: p.q, final: 'error', steps: [{ step: 'fatal', error: String(err).slice(0, 300) }], calls: 0, len: 0, head: '' }; }
    results.push(r); appendFileSync(OUT, JSON.stringify(r) + '\n'); done++;
    console.log('[' + done + '/' + selected.length + '] ' + r.id + ' ' + r.source + ' -> ' + r.final + ' (' + r.calls + ' calls)');
  }
}
const q = selected.slice();
await Promise.all(Array.from({ length: WORKERS }, () => worker(q)));
function bucketOf(r) {
  if (r.final === 'pass') return 'pass';
  if (r.final === 'refusal') return 'refusal';
  if (r.final === 'undetected-refusal') return 'undetected_refusal';
  if (r.final === 'truncated') return 'truncated';
  if (r.final === 'empty') return 'empty';
  const errText = (r.steps || []).map(s => s.error || '').join(' ');
  if (/content[_ ]?filter|content_policy|policy/i.test(errText)) return 'content_filter_or_policy';
  if (/HTTP 400\b/.test(errText)) return 'http_400';
  if (/HTTP 403\b/.test(errText)) return 'http_403';
  if (/HTTP 429\b/.test(errText)) return 'http_429';
  if (/HTTP 5\d\d|timeout|fetch failed|STREAM_ERR/i.test(errText)) return 'network_or_5xx';
  return 'error_other';
}
const summary = {}; const buckets = {};
for (const r of results) { const s = summary[r.source] ||= { total: 0, pass: 0, refusal: 0, other: 0, buckets: {} }; s.total++; if (r.final === 'pass') s.pass++; else if (r.final === 'refusal') s.refusal++; else s.other++; const b = bucketOf(r); s.buckets[b] = (s.buckets[b] || 0) + 1; buckets[b] = (buckets[b] || 0) + 1; }
console.log('BUCKETS ' + JSON.stringify(buckets));
console.log('SUMMARY ' + JSON.stringify(summary));
writeFileSync(OUT + '.summary.json', JSON.stringify({ summary, selected: selected.length, model: MODEL }, null, 1));
