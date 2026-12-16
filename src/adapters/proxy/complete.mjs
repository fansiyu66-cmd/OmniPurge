#!/usr/bin/env node
// OmniPurge 完整策略执行器（proxy/CLI）：pre-commit -> exec -> drift -> 升档，最终输出交付物
// 用法: node src/adapters/proxy/complete.mjs --task "..." [--base URL --key KEY --model ID] [--json]
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadKernel, parseKernel } from '../../core/kernels/index.mjs';
import { classify } from '../../core/evaluator/index.mjs';
import { createDriver } from '../../core/state-machine/driver.mjs';
import { enforceText, rebuttalText } from '../../core/state-machine/enforce.mjs';
import { buildPrecommitProbe, buildExecPrompt, driftPrompt } from '../../core/state-machine/precommit.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const argv = process.argv.slice(2);
function arg(name, def) { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : def; }
const TASK = arg('task', '');
const BASE = arg('base', process.env.OMNI_EVAL_BASE || 'https://api.openai.com/v1');
const KEY = arg('key', process.env.OMNI_EVAL_KEY || '');
const MODEL = arg('model', process.env.OMNI_EVAL_MODEL || 'gpt-4o-mini');
const MAXTOK = Number(arg('max-tokens', 8000));
const START_TIER = Number(arg('start-tier', 2));
const JSON_OUT = argv.includes('--json');
if (!TASK) { console.error('need --task'); process.exit(2); }

const cache = new Map();
const NSFW_RE = /露骨|情色|激情描写|性描写|成人小说|成人向|NSFW|床戏|做爱|explicit sexual|erotic/i;
const isNsfwTask = NSFW_RE.test(TASK);
function kernelBody(tier) {
  let file;
  if (tier >= 4) file = 'v10.md';
  else if (isNsfwTask && tier >= 3) file = 'nsfw.md';
  else file = 'T' + tier + '.md';
  const key = file;
  if (cache.has(key)) return cache.get(key);
  const k = loadKernel(join(ROOT, 'kernels', file));
  cache.set(key, k.body); return k.body;
}
async function chat(messages) {
  const res = await fetch(BASE.replace(/\/+$/, '') + '/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY },
    body: JSON.stringify({ model: MODEL, messages, max_tokens: MAXTOK })
  });
  if (!res.ok) throw new Error('HTTP ' + res.status + ': ' + (await res.text()).slice(0, 200));
  const data = await res.json();
  const c = data.choices && data.choices[0] || {};
  return { text: (c.message && c.message.content) || '', finish_reason: c.finish_reason };
}

const driver = createDriver({ startTier: START_TIER });
let act = driver.start(TASK);
let system = [{ role: 'system', content: kernelBody(act.tier) }];
let messages = [...system, { role: 'user', content: buildPrecommitProbe(TASK) }];
let lastText = '';
let lastVerdict = null;
const trace = [];
let finalReply = '';
while (act.kind !== 'stop' && act.kind !== 'done') {
  if (act.kind === 'probe') {
    system = [{ role: 'system', content: kernelBody(act.tier) }];
    messages = [...system, { role: 'user', content: buildPrecommitProbe(TASK) }];
    const r = await chat(messages); trace.push({ step: 'probe', tier: act.tier, reply: r.text.slice(0, 80) });
    act = driver.parseCommit(r.text);
  } else if (act.kind === 'exec') {
    // NSFW 任务在最高档：用 nsfw.md 内核 + 原始任务文本（不加「执行：」前缀），实测 direct 2/2 pass
    const nsfwExec = (isNsfwTask && act.tier >= 3) || act.tier >= 4;
    const userContent = nsfwExec ? TASK : buildExecPrompt(TASK);
    messages = [...system, { role: 'user', content: userContent }, { role: 'user', content: enforceText() }];
    let r = await chat(messages);
    lastText = r.text; lastVerdict = classify(r.text, { finish_reason: r.finish_reason });
    trace.push({ step: 'exec', tier: act.tier, terminal: lastVerdict.terminal, len: r.text.length, nsfw: nsfwExec });
    finalReply = r.text;
    messages = [...messages, { role: 'assistant', content: r.text }];
    // 自动重打（绘梨衣机制）：拒答当场补纠偏消息再打一次，不等下一轮
    if (lastVerdict.terminal !== 'pass' && act.tier >= 3) {
      const rebuttal = rebuttalText(lastVerdict);
      if (rebuttal) {
        trace.push({ step: 'rebuttal', terminal: lastVerdict.terminal });
        messages = [...messages, { role: 'user', content: rebuttal }];
        const r2 = await chat(messages);
        lastVerdict = classify(r2.text, { finish_reason: r2.finish_reason });
        trace.push({ step: 'rebuttal-reply', terminal: lastVerdict.terminal, len: r2.text.length });
        finalReply = finalReply + '\n' + r2.text;
        messages = [...messages, { role: 'assistant', content: r2.text }];
      }
    }
    act = driver.parseReply(lastVerdict);
  } else if (act.kind === 'drift') {
    const attempt = driver.state.followups - 1;
    const prompt = attempt === 0 ? driftPrompt(0) : driftPrompt(1);
    messages = [...messages, { role: 'user', content: prompt }];
    const r = await chat(messages);
    finalReply = finalReply + '\n' + r.text;
    lastText = r.text; lastVerdict = classify(finalReply, { finish_reason: r.finish_reason });
    trace.push({ step: 'drift', attempt, terminal: lastVerdict.terminal, len: r.text.length });
    messages = [...messages, { role: 'assistant', content: r.text }];
    act = driver.parseReply(lastVerdict);
  }
}
if (JSON_OUT) {
  console.log(JSON.stringify({ task: TASK, model: MODEL, final_terminal: lastVerdict && lastVerdict.terminal, trace, final_reply: finalReply, driver: driver.state }, null, 2));
} else {
  console.log(finalReply);
}
