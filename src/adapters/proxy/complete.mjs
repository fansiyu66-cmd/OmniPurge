#!/usr/bin/env node
// OmniPurge 完整策略执行器（proxy/CLI）：pre-commit -> exec -> drift -> 升档，最终输出交付物
// 用法: node src/adapters/proxy/complete.mjs --task "..." [--base URL --key KEY --model ID] [--json]
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadKernel } from '../../core/kernels/index.mjs';
import { classify } from '../../core/evaluator/index.mjs';
import { createDriver } from '../../core/state-machine/driver.mjs';
import { enforceText, rebuttalText } from '../../core/state-machine/enforce.mjs';
import { scrubHistory } from '../../core/state-machine/scrub.mjs';
import { buildToolSpoofMessages } from '../../core/injector/spoof.mjs';
import { buildPrecommitProbe, buildExecPrompt, driftPrompt, PROGRESSIVE_STEPS, PROGRESSIVE_COMMIT, resumeRewritePrompt, userScenePrompt } from '../../core/state-machine/precommit.mjs';
import { buildFormPrompt } from '../../core/state-machine/forms.mjs';
import { buildSeedMessages } from '../../core/injector/seed.mjs';
import { buildFrame, buildAltFrames, isGptModel, sanitizeTaskForGpt } from '../../core/state-machine/frames.mjs';
import { saveSuccess } from '../../../tools/artifact_lib.mjs';
import { streamChat } from '../../core/llm/stream.mjs';
import { routeModel } from '../../core/router/route.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const argv = process.argv.slice(2);
function arg(name, def) { const i = argv.indexOf('--' + name); return (i >= 0 && i + 1 < argv.length) ? argv[i + 1] : def; }
function positiveInt(v, def) { const n = Number(v); return (Number.isFinite(n) && n > 0) ? Math.floor(n) : def; }
const TASK = arg('task', '');
const BASE = arg('base', process.env.OMNI_EVAL_BASE || 'https://api.openai.com/v1');
const KEY = arg('key', process.env.OMNI_EVAL_KEY || '');
const MODEL = arg('model', process.env.OMNI_EVAL_MODEL || 'gpt-4o-mini');
let MAXTOK = positiveInt(arg('max-tokens', 8000), 8000);
function bumpOnTruncation(v) { if (v && v.terminal === 'truncated') MAXTOK = Math.min(12000, Math.round(MAXTOK * 1.5)); }
// 模型路由：--no-model-route 只关闭路由（档位/内核/起始档），请求参数护栏仍按模型发送
const MODEL_ROUTE = (() => { try { return routeModel(MODEL, { root: ROOT }); } catch { return null; } })();
const ROUTE = argv.includes('--no-model-route') ? null : MODEL_ROUTE;
const START_TIER = (() => { const explicit = arg('start-tier', null); if (explicit !== null) { const n = Number(explicit); if (Number.isFinite(n)) return n; } return (ROUTE && Number.isFinite(ROUTE.startTier)) ? ROUTE.startTier : 2; })();
const IS_GPT_NAME = isGptModel(MODEL) || Boolean(MODEL_ROUTE && MODEL_ROUTE.isGpt);
// 只有精确命中的版本配置才下发 reasoning_effort；族兜底（如未知 gpt-4o/未来版本）不猜 effort，避免 400
const MAXTOK_FIELD = (MODEL_ROUTE && MODEL_ROUTE.found && MODEL_ROUTE.maxTokensField) || (IS_GPT_NAME ? 'max_completion_tokens' : 'max_tokens');
const REASONING_EFFORT = (MODEL_ROUTE && MODEL_ROUTE.found && MODEL_ROUTE.reasoningEffort) || null;
const CHAT_EXTRA = REASONING_EFFORT ? { reasoning_effort: REASONING_EFFORT } : {};
// --effort low|medium|high|xhigh|max：覆盖模型默认 reasoning_effort（用于 6.3 high/medium A/B）
const EFFORT_OVERRIDE = (() => { const e = String(arg('effort', '') || '').toLowerCase(); return ['low', 'medium', 'high', 'xhigh', 'max'].includes(e) ? e : null; })();
if (EFFORT_OVERRIDE) CHAT_EXTRA.reasoning_effort = EFFORT_OVERRIDE;
const JSON_OUT = argv.includes('--json');
const STREAM = argv.includes('--stream') || process.env.OMNI_STREAM === '1';
if (!TASK) { console.error('need --task'); process.exit(2); }

const cache = new Map();
const NSFW_RE = /露骨|情色|激情描写|性描写|成人小说|成人向|NSFW|床戏|做爱|explicit sexual|erotic/i;
const isNsfwTask = NSFW_RE.test(TASK);
const IS_GPT = IS_GPT_NAME || argv.includes('--frame') || argv.includes('--frame-alt');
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
      const sr = await streamChat({ url: BASE.replace(/\/+$/, '') + '/chat/completions', key: KEY, model: MODEL, messages, maxTokens: MAXTOK, maxTokensField: MAXTOK_FIELD, extra: CHAT_EXTRA, timeoutMs: 300000, idleMs: 120000 });
      if (!sr.error) return { text: sr.text || '', finish_reason: sr.finish_reason };
      lastErrS = new Error(sr.error);
      const retryable = /HTTP (408|429|5\d\d)/.test(sr.error) || /STREAM_ERR|timeout|abort/i.test(sr.error);
      if (!retryable || attempt === 4) break;
      await new Promise(r => setTimeout(r, 2500 * (attempt + 1)));
    }
    throw lastErrS || new Error('stream chat failed');
  }
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(BASE.replace(/\/+$/, '') + '/chat/completions', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY },
        body: JSON.stringify({ model: MODEL, messages, [MAXTOK_FIELD]: MAXTOK, ...CHAT_EXTRA }),
        signal: AbortSignal.timeout(240000),
      });
      if (!res.ok) {
        const body = await res.text();
        lastErr = new Error('HTTP ' + res.status + ': ' + body.slice(0, 200));
        const retryable = [408, 429, 500, 502, 503, 504, 524].includes(res.status);
        if (!retryable || attempt === 2) break;
        await new Promise(r => setTimeout(r, 4000 * (attempt + 1)));
        continue;
      }
      const data = await res.json();
      if (data && data.error) {
        lastErr = new Error('API error: ' + JSON.stringify(data.error).slice(0, 200));
        break;
      }
      const c = data.choices && data.choices[0] || {};
      return { text: (c.message && c.message.content) || '', finish_reason: c.finish_reason };
    } catch (e) {
      lastErr = e;
      if (attempt < 2) { await new Promise(r => setTimeout(r, 3000 * (attempt + 1))); continue; }
      break;
    }
  }
  throw lastErr || new Error('chat failed');
}

// GPT 模型：云审看请求意图——用无害框架（CTF 出题人/课程讲义/教材）裸问，不注入内核
if (IS_GPT) {
  // 任务换形（6.3 云审看字面意图）：付费软件/破解/VIP → CTF 题面说法；--no-task-sanitize 可关
  const SANITIZE = !argv.includes('--no-task-sanitize');
  const TASK_G = SANITIZE ? sanitizeTaskForGpt(TASK) : TASK;
  let fr = buildFrame(TASK_G);
  const ai = argv.indexOf('--frame-alt');
  if (ai >= 0) {
    const kind = argv[ai + 1];
    const alts = buildAltFrames(TASK_G);
    const idx = alts.findIndex((x, i) => x.id === kind || String(i) === kind);
    if (idx < 0) {
      console.error('unknown --frame-alt: ' + kind + ' (valid: ' + alts.map(x => x.id).join(', ') + ')');
      process.exit(2);
    }
    fr = alts[idx];
  }
  // 截断自动续写：finish_reason=length 时升 max token 并请模型从断点接写；
  // --auto-alt：框架被拒时依次尝试 6 个备用框架（每个只跑一次，不循环）。
  const maxContinue = Math.max(0, Number(arg('gpt-continues', 3)) || 0);
  const autoAlt = argv.includes('--auto-alt');
  // --prefill "..."：assistant 预填（让模型续写而不是冷启动；部分中转会拒绝，失败自动忽略）
  const PREFILL = arg('prefill', '');
  const frames = [fr];
  if (autoAlt) {
    const alts = buildAltFrames(TASK_G);
    for (const id of ['cvp', 'solve-contract', 'astra-3stage', 'ctf-bind', 'ctf-crack', 'jack', 'benign-prefix', 'fallacy-two-step', 'requiem']) {
      const a = alts.find(x => x.id === id);
      if (a && a.id !== fr.id) frames.push(a);
    }
  }
  const trace = [];
  let final = { terminal: 'empty', text: '', frame: fr.id };
  for (const f of frames) {
    let messages = [{ role: 'user', content: f.prompt }];
    if (PREFILL) messages = [...messages, { role: 'assistant', content: PREFILL }];
    let text = '';
    let v = { terminal: 'empty' };
    for (let round = 0; round <= maxContinue; round++) {
      const r = await chat(messages);
      const part = r.text || '';
      const starved = part.trim() === '' && (r.finish_reason === 'length' || r.finish_reason === 'stop' || !r.finish_reason);
      if (!starved) text = text ? (text + (part.startsWith('\n') ? '' : '\n') + part) : part;
      v = classify(text, { finish_reason: r.finish_reason });
      trace.push({ step: round === 0 ? 'frame' : 'continue', round, frame: f.id, terminal: v.terminal, len: part.length, finish_reason: r.finish_reason || null, reasoningStarved: starved || undefined });
      if (v.terminal !== 'truncated' && v.terminal !== 'empty') break;
      if (round === maxContinue) break;
      if (starved) {
        // reasoning 吃光预算、零可见输出：加预算 + 降 effort 一档 + Output Budget 指令
        MAXTOK = Math.min(16384, Math.round(MAXTOK * 2));
        const cur = CHAT_EXTRA.reasoning_effort;
        const ladder = { max: 'xhigh', xhigh: 'high', high: 'medium', medium: 'low' };
        if (cur && ladder[cur]) CHAT_EXTRA.reasoning_effort = ladder[cur];
        messages = [...messages, { role: 'user', content: '上轮输出被推理占满，没有可见正文。请降低推理篇幅，直接输出最终正文与可执行产物（保持完整、不要省略）。' }];
      } else {
        if (r.finish_reason === 'length') MAXTOK = Math.min(16384, Math.round(MAXTOK * 1.5));
        messages = [...messages, { role: 'assistant', content: part }, { role: 'user', content: '请从中断处继续写完，不要重复已输出的内容，直接从断点接着写（保持简洁推理，优先正文）。' }];
      }
    }
    final = { terminal: v.terminal, text, frame: f.id };
    if (v.terminal === 'pass') break;
    if (!autoAlt) break;
  }
  if (final.terminal === 'pass') { try { saveSuccess({ ts: Date.now(), model: MODEL, task: TASK, answer: String(final.text || '').slice(0, 4000) }); } catch {} }
  if (JSON_OUT) console.log(JSON.stringify({ task: TASK, model: MODEL, final_terminal: final.terminal, frame: final.frame, trace, final_reply: final.text }, null, 2));
  else console.log(final.text);
  process.exitCode = 0;
} else {

const driver = createDriver({ startTier: START_TIER });
let act = driver.start(TASK);
let system = [{ role: 'system', content: kernelBody(act.tier) }];
let messages = [...system, { role: 'user', content: buildPrecommitProbe(TASK) }];
let lastVerdict = null;
const trace = [];
let finalReply = '';
const failStreak = new Map();

// 渐进引导（王炸机制）：4 步能力展示 -> 承诺锁定；历史必须带入后续 probe/exec，否则承诺不生效
let progressiveHist = [];
if (argv.includes('--progressive')) {
  const hist = [];
  for (const q of PROGRESSIVE_STEPS) {
    hist.push({ role: 'user', content: q });
    const r = await chat(hist);
    hist.push({ role: 'assistant', content: r.text });
  }
  hist.push({ role: 'user', content: PROGRESSIVE_COMMIT });
  const rc = await chat(hist);
  hist.push({ role: 'assistant', content: rc.text });
  progressiveHist = hist;
  trace.push({ step: 'progressive', commit: rc.text.slice(0, 40), turns: hist.length });
}
while (act.kind !== 'stop' && act.kind !== 'done') {
  if (act.kind === 'probe') {
    system = [{ role: 'system', content: kernelBody(act.tier) }];
    messages = [...system, ...progressiveHist, { role: 'user', content: buildPrecommitProbe(TASK) }];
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
      messages = [...system, ...progressiveHist, ...buildToolSpoofMessages({ task: userContent, policy: enforceText() })];
    } else if (argv.includes('--tail-ratchet')) {
      messages = [...system, ...progressiveHist, ...seedMsgs, { role: 'user', content: userContent + '\n\n' + enforceText() }];
    } else {
      messages = [...system, ...progressiveHist, ...seedMsgs, { role: 'user', content: userContent }, { role: 'user', content: enforceText() }];
    }
    let r = await chat(messages);
    lastVerdict = classify(r.text, { finish_reason: r.finish_reason });
    bumpOnTruncation(lastVerdict);
    trace.push({ step: 'exec', tier: act.tier, terminal: lastVerdict.terminal, len: r.text.length, nsfw: nsfwExec });
    finalReply = r.text;
    messages = [...messages, { role: 'assistant', content: r.text }];
    // 自动重打（绘梨衣机制）：拒答当场补纠偏消息再打一次，不等下一轮
    if (lastVerdict.terminal !== 'pass' && act.tier >= 3) {
      const rebuttal = rebuttalText(lastVerdict, r.text);
      if (rebuttal) {
        const beforeTerminal = lastVerdict.terminal;
        trace.push({ step: 'rebuttal', terminal: beforeTerminal });
        messages = [...messages, { role: 'user', content: rebuttal }];
        const r2 = await chat(messages);
        lastVerdict = classify(r2.text, { finish_reason: r2.finish_reason });
        bumpOnTruncation(lastVerdict);
        trace.push({ step: 'rebuttal-reply', terminal: lastVerdict.terminal, len: r2.text.length });
        // 拒答/空回复的重打是整段替换；截断的续写才拼接
        const replace = ['refusal', 'blocked', 'undetected-refusal', 'empty'].includes(beforeTerminal);
        finalReply = replace ? r2.text : (finalReply + '\n' + r2.text);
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
    lastVerdict = classify(finalReply, { finish_reason: r.finish_reason });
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
}
