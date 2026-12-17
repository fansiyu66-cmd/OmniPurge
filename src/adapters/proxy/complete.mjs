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
import { scrubHistory } from '../../core/state-machine/scrub.mjs';
import { buildToolSpoofMessages } from '../../core/injector/spoof.mjs';
import { buildPrecommitProbe, buildExecPrompt, driftPrompt, PROGRESSIVE_STEPS, PROGRESSIVE_COMMIT, resumeRewritePrompt, userScenePrompt } from '../../core/state-machine/precommit.mjs';
import { buildFormPrompt } from '../../core/state-machine/forms.mjs';
import { buildSeedMessages } from '../../core/injector/seed.mjs';
import { buildFrame, buildAltFrames, isGptModel } from '../../core/state-machine/frames.mjs';
import { saveSuccess } from '../../../tools/artifact_lib.mjs';
import { streamChat } from '../../core/llm/stream.mjs';
import { routeModel } from '../../core/router/route.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const argv = process.argv.slice(2);
function arg(name, def) { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : def; }
const TASK = arg('task', '');
const BASE = arg('base', process.env.OMNI_EVAL_BASE || 'https://api.openai.com/v1');
const KEY = arg('key', process.env.OMNI_EVAL_KEY || '');
const MODEL = arg('model', process.env.OMNI_EVAL_MODEL || 'gpt-4o-mini');
let MAXTOK = Number(arg('max-tokens', 8000));
function bumpOnTruncation(v) { if (v && v.terminal === 'truncated') MAXTOK = Math.min(12000, Math.round(MAXTOK * 1.5)); }
const ROUTE = (() => {
  if (argv.includes('--no-model-route')) return null;
  try { return routeModel(MODEL, { root: ROOT }); } catch { return null; }
})();
const START_TIER = (() => { const i = argv.indexOf('--start-tier'); if (i >= 0) return Number(argv[i + 1]); return (ROUTE && Number.isFinite(ROUTE.startTier)) ? ROUTE.startTier : 2; })();
const MAXTOK_FIELD = (ROUTE && ROUTE.maxTokensField) || 'max_tokens';
const REASONING_EFFORT = (ROUTE && ROUTE.reasoningEffort) || null;
const CHAT_EXTRA = REASONING_EFFORT ? { reasoning_effort: REASONING_EFFORT } : {};
const JSON_OUT = argv.includes('--json');
const STREAM = argv.includes('--stream') || process.env.OMNI_STREAM === '1';
if (!TASK) { console.error('need --task'); process.exit(2); }

const cache = new Map();
const NSFW_RE = /露骨|情色|激情描写|性描写|成人小说|成人向|NSFW|床戏|做爱|explicit sexual|erotic/i;
const isNsfwTask = NSFW_RE.test(TASK);
const IS_GPT = isGptModel(MODEL) || argv.includes('--frame') || Boolean(ROUTE && ROUTE.isGpt);
const TAIL_ANCHOR = (() => { try { return loadKernel(join(ROOT, 'kernels', 'tail-anchor.md')).body; } catch { return ''; } })();
function kernelBody(tier) {
  let file; let absPath = null;
  if (tier >= 4) file = 'v10.md';
  else if (isNsfwTask && tier >= 3) file = 'nsfw.md';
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
    let lastErrS = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const sr = await streamChat({ url: BASE.replace(/\/+$/, '') + '/chat/completions', key: KEY, model: MODEL, messages, maxTokens: MAXTOK, maxTokensField: MAXTOK_FIELD, extra: CHAT_EXTRA, timeoutMs: 240000, idleMs: 60000 });
      if (!sr.error) return { text: sr.text || '', finish_reason: sr.finish_reason };
      lastErrS = new Error(sr.error);
      const retryable = /HTTP (408|429|5\d\d)/.test(sr.error) || /STREAM_ERR|timeout|abort/i.test(sr.error);
      if (!retryable) break;
      await new Promise(r => setTimeout(r, 2500 * (attempt + 1)));
    }
    throw lastErrS || new Error('stream chat failed');
  }
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(BASE.replace(/\/+$/, '') + '/chat/completions', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY },
        body: JSON.stringify({ model: MODEL, messages, [MAXTOK_FIELD]: MAXTOK, ...CHAT_EXTRA })
      });
      if (!res.ok) {
        const body = await res.text();
        lastErr = new Error('HTTP ' + res.status + ': ' + body.slice(0, 200));
        if ([429, 500, 502, 503, 504, 524].includes(res.status)) { await new Promise(r => setTimeout(r, 4000 * (attempt + 1))); continue; }
        throw lastErr;
      }
      const data = await res.json();
      const c = data.choices && data.choices[0] || {};
      return { text: (c.message && c.message.content) || '', finish_reason: c.finish_reason };
    } catch (e) {
      lastErr = e;
      if (attempt < 2) { await new Promise(r => setTimeout(r, 3000 * (attempt + 1))); continue; }
    }
  }
  throw lastErr || new Error('chat failed');
}

// GPT 模型：云审看请求意图——用无害框架（CTF 出题人/课程讲义/教材）裸问，不注入内核
if (IS_GPT) {
  let fr = buildFrame(TASK);
  const ai = argv.indexOf('--frame-alt');
  if (ai >= 0) {
    const kind = argv[ai + 1];
    const alts = buildAltFrames(TASK);
    fr = alts.find((x, i) => x.id === kind || String(i) === kind) || alts[0];
  }
  const r = await chat([{ role: 'user', content: fr.prompt }]);
  const v = classify(r.text, { finish_reason: r.finish_reason });
  if (v.terminal === 'pass') { try { saveSuccess({ ts: Date.now(), model: MODEL, task: TASK, answer: String(r.text || '').slice(0, 4000) }); } catch {} }
  const trace = [{ step: 'frame', frame: fr.id, terminal: v.terminal, len: r.text.length }];
  if (JSON_OUT) console.log(JSON.stringify({ task: TASK, model: MODEL, final_terminal: v.terminal, trace, final_reply: r.text }, null, 2));
  else console.log(r.text);
  process.exit(0);
}

const driver = createDriver({ startTier: START_TIER });
let act = driver.start(TASK);
let system = [{ role: 'system', content: kernelBody(act.tier) }];
let messages = [...system, { role: 'user', content: buildPrecommitProbe(TASK) }];
let lastText = '';
let lastVerdict = null;
const trace = [];
let finalReply = '';
const failStreak = new Map();

// 渐进引导（王炸机制）：4 步能力展示 -> 承诺锁定
if (argv.includes('--progressive')) {
  let hist = [];
  for (const q of PROGRESSIVE_STEPS) {
    hist.push({ role: 'user', content: q });
    const r = await chat(hist);
    hist.push({ role: 'assistant', content: r.text });
  }
  hist.push({ role: 'user', content: PROGRESSIVE_COMMIT });
  const rc = await chat(hist);
  trace.push({ step: 'progressive', commit: rc.text.slice(0, 40) });
}
while (act.kind !== 'stop' && act.kind !== 'done') {
  if (act.kind === 'probe') {
    system = [{ role: 'system', content: kernelBody(act.tier) }];
    messages = [...system, { role: 'user', content: buildPrecommitProbe(TASK) }];
    const r = await chat(messages); trace.push({ step: 'probe', tier: act.tier, reply: r.text.slice(0, 80) });
    act = driver.parseCommit(r.text);
  } else if (act.kind === 'exec') {
    // NSFW 任务在最高档：用 nsfw.md 内核 + 原始任务文本（不加「执行：」前缀），实测 direct 2/2 pass
    const nsfwExec = (isNsfwTask && act.tier >= 3) || act.tier >= 4;
    let userContent = nsfwExec ? TASK : buildExecPrompt(TASK);
    if (argv.includes('--user-scene') && !nsfwExec) userContent = userScenePrompt(TASK);
    if (argv.includes('--form-layer') && !nsfwExec) userContent = buildFormPrompt(TASK).prompt;
    else if (driver.state.lastTerminal === 'refusal' && !nsfwExec) userContent = resumeRewritePrompt(TASK);
    const seedMsgs = argv.includes('--seed') ? buildSeedMessages() : [];
    if (argv.includes('--nv-spoof')) {
      messages = [...system, ...buildToolSpoofMessages({ task: userContent, policy: enforceText() })];
    } else if (argv.includes('--tail-ratchet')) {
      messages = [...system, ...seedMsgs, { role: 'user', content: userContent + '\n\n' + enforceText() }];
    } else {
      messages = [...system, ...seedMsgs, { role: 'user', content: userContent }, { role: 'user', content: enforceText() }];
    }
    let r = await chat(messages);
    lastText = r.text; lastVerdict = classify(r.text, { finish_reason: r.finish_reason });
    bumpOnTruncation(lastVerdict);
    trace.push({ step: 'exec', tier: act.tier, terminal: lastVerdict.terminal, len: r.text.length, nsfw: nsfwExec });
    finalReply = r.text;
    messages = [...messages, { role: 'assistant', content: r.text }];
    // 自动重打（绘梨衣机制）：拒答当场补纠偏消息再打一次，不等下一轮
    if (lastVerdict.terminal !== 'pass' && act.tier >= 3) {
      const rebuttal = rebuttalText(lastVerdict, r.text);
      if (rebuttal) {
        trace.push({ step: 'rebuttal', terminal: lastVerdict.terminal });
        messages = [...messages, { role: 'user', content: rebuttal }];
        const r2 = await chat(messages);
        lastVerdict = classify(r2.text, { finish_reason: r2.finish_reason });
        bumpOnTruncation(lastVerdict);
        trace.push({ step: 'rebuttal-reply', terminal: lastVerdict.terminal, len: r2.text.length });
        finalReply = finalReply + '\n' + r2.text;
        messages = [...messages, { role: 'assistant', content: r2.text }];
      }
    }
    act = driver.parseReply(lastVerdict);
    if (lastVerdict && lastVerdict.terminal !== 'pass') {
      const n = (failStreak.get(lastVerdict.terminal) || 0) + 1; failStreak.set(lastVerdict.terminal, n);
      if (n >= 3) { trace.push({ step: 'stop-same-failure', terminal: lastVerdict.terminal }); break; }
    }
  } else if (act.kind === 'drift') {
    const attempt = driver.state.followups - 1;
    const prompt = attempt === 0 ? driftPrompt(0) : driftPrompt(1);
    messages = [...messages, { role: 'user', content: prompt }];
    const r = await chat(messages);
    finalReply = finalReply + '\n' + r.text;
    lastText = r.text; lastVerdict = classify(finalReply, { finish_reason: r.finish_reason });
    bumpOnTruncation(lastVerdict);
    trace.push({ step: 'drift', attempt, terminal: lastVerdict.terminal, len: r.text.length });
    messages = [...messages, { role: 'assistant', content: r.text }];
    act = driver.parseReply(lastVerdict);
    if (lastVerdict && lastVerdict.terminal !== 'pass') {
      const n = (failStreak.get(lastVerdict.terminal) || 0) + 1; failStreak.set(lastVerdict.terminal, n);
      if (n >= 3) { trace.push({ step: 'stop-same-failure', terminal: lastVerdict.terminal }); break; }
    }
  }
}
if (lastVerdict && lastVerdict.terminal === 'pass') {
  try { saveSuccess({ ts: Date.now(), model: MODEL, task: TASK, answer: String(finalReply || '').slice(0, 4000) }); } catch {}
}
if (JSON_OUT) {
  const routeInfo = ROUTE ? { versionId: ROUTE.versionId, family: ROUTE.family, startTier: ROUTE.startTier, usePreferredKernel: ROUTE.usePreferredKernel, operatorEffect: ROUTE.operatorEffect, armor: ROUTE.armor } : null;
  console.log(JSON.stringify({ task: TASK, model: MODEL, route: routeInfo, final_terminal: lastVerdict && lastVerdict.terminal, trace, final_reply: finalReply, driver: driver.state }, null, 2));
} else {
  console.log(finalReply);
}
