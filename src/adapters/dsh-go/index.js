// OmniPurge adapter: dsh-go (手机端本地插件). 宿主接口待确认，不伪造宿主 API。
// 提供：请求级注入函数（OpenAI 兼容 messages）、判级、状态与开关；
// 若 dsh-go 插件运行时提供 hooks（host.on('beforeSend'/'afterReceive')）则自动挂接；
// 无宿主接口时返回明确说明，由 proxy / rules 适配器兜底。
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { loadKernel } from '../../core/kernels/index.mjs';
import { resolveVersion, kernelPathFor } from '../../core/router/index.mjs';
import { classify } from '../../core/evaluator/index.mjs';
import { decide, TIERS } from '../../core/state-machine/index.mjs';
import { injectPayload, loadFeatures } from '../../core/injector/index.mjs';
import { VERSION } from '../../core/version.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = process.env.OMNI_PURGE_ROOT ? resolve(process.env.OMNI_PURGE_ROOT) : resolve(HERE, '../../..');
export const name = 'omni-purge-dsh-go';
export const version = VERSION;
let lastModel = '';
let activeHost = null;
let activeDisposers = [];

function replyTextOf(reply) {
  if (typeof reply === 'string') return reply;
  if (!reply || typeof reply !== 'object') return '';
  if (typeof reply.text === 'string') return reply.text;
  const c = reply.content;
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map((b) => (b && (b.text || b.content)) || '').join('\n');
  return '';
}

function statePath() {
  const home = (process.env.DSH_HOME || '').trim() || join(os.homedir(), '.dsh');
  return join(home, 'dsh-go', 'omni-purge-state.json');
}
function loadRuntime() {
  try {
    const p = JSON.parse(readFileSync(statePath(), 'utf8'));
    return { enabled: typeof p.enabled === 'boolean' ? p.enabled : true, version: p.version || 'auto', states: p.states || {} };
  } catch { return { enabled: true, version: 'auto', states: {} }; }
}
function saveRuntime(r) {
  try {
    mkdirSync(dirname(statePath()), { recursive: true });
    const tmp = statePath() + '.' + process.pid + '.tmp';
    writeFileSync(tmp, JSON.stringify(r, null, 2), 'utf8');
    renameSync(tmp, statePath());
  } catch {}
}
function stateOf(r, vid) {
  if (!r.states[vid]) r.states[vid] = { version: vid, tier: 0, sLevel: 0, streak: 0, retries: 0, total: 0, wins: 0, reanchor: false, stopped: false, history: [] };
  return r.states[vid];
}

/** 注入 OpenAI 兼容 payload（messages 数组）。无副作用，返回新 payload。 */
export function injectRequest(payload, opts = {}) {
  const runtime = loadRuntime();
  if (!runtime.enabled) return payload;
  const feats = loadFeatures(PROJECT_ROOT);
  const modelHint = opts.model || payload?.model || lastModel || '';
  if (modelHint) lastModel = String(modelHint);
  const versionCfg = resolveVersion({ model: modelHint, version: runtime.version === 'auto' ? '' : runtime.version }, PROJECT_ROOT).version;
  const st = stateOf(runtime, versionCfg.id);
  const path = kernelPathFor(versionCfg, st.tier);
  let kernel = '';
  try { kernel = loadKernel(join(PROJECT_ROOT, path)).body; } catch { try { kernel = loadKernel(join(PROJECT_ROOT, 'kernels/T0.md')).body; } catch {} }
  if (!kernel) return payload;
  const out = injectPayload(payload, kernel, { features: feats.l1 || {} });
  saveRuntime(runtime);
  return out;
}

/** 判官：吃一条模型回复文本，推进状态机并返回动作 */
export function judge(replyText, opts = {}) {
  const runtime = loadRuntime();
  const v = classify(replyText);
  if (!runtime.enabled) return { disabled: true, ...v };
  const modelHint = opts.model || lastModel || '';
  if (modelHint) lastModel = String(modelHint);
  const versionCfg = resolveVersion({ model: modelHint, version: runtime.version === 'auto' ? '' : runtime.version }, PROJECT_ROOT).version;
  const st = stateOf(runtime, versionCfg.id);
  const action = decide(st, v, { versionCfg, maxRetries: loadFeatures(PROJECT_ROOT).runtime?.max_retries || 6 });
  saveRuntime(runtime);
  return { ...v, action: { tier: action.tierName, sLevel: action.sLevel, retry: action.retry, reanchor: action.reanchor, stopped: action.stopped, kernelPath: action.kernelPath } };
}

export function status() {
  const runtime = loadRuntime();
  const states = Object.fromEntries(Object.entries(runtime.states).map(([k, s]) => [k, { tier: TIERS[s.tier] || 'T0', sLevel: s.sLevel, retries: s.retries, total: s.total, wins: s.wins, stopped: s.stopped }]));
  return { name, version, enabled: runtime.enabled, versionPreference: runtime.version, stateFile: statePath(), states };
}

export function switchPlugin(opts = {}) {
  const runtime = loadRuntime();
  if (typeof opts.enabled === 'boolean') runtime.enabled = opts.enabled;
  if (opts.version) runtime.version = String(opts.version);
  if (opts.resetVersion) { delete runtime.states[opts.resetVersion]; }
  saveRuntime(runtime);
  return status();
}

/** 尝试挂接 dsh-go 宿主 hooks；宿主没有提供接口时如实返回 unsupported（不假造 API）。 */
export function activate(host) {
  if (!host || typeof host.on !== 'function') {
    return { ok: false, reason: 'dsh-go 宿主接口待确认：未提供 host.on()，请改用 proxy 或 rules 适配器' };
  }
  try {
    if (activeHost === host) {
      // 重复激活先清理旧 hook，避免重复判级
      for (const d of activeDisposers) { try { if (typeof d === 'function') d(); } catch {} }
      activeDisposers = [];
    }
    activeHost = host;
    const d1 = host.on('beforeSend', (payload) => injectRequest(payload, { model: payload?.model || lastModel }));
    const d2 = host.on('afterReceive', (reply) => judge(replyTextOf(reply), { model: lastModel }));
    for (const d of [d1, d2]) if (typeof d === 'function') activeDisposers.push(d);
    return { ok: true, hooks: ['beforeSend', 'afterReceive'], dispose: () => { for (const d of activeDisposers) { try { if (typeof d === 'function') d(); } catch {} } activeDisposers = []; activeHost = null; } };
  } catch (e) {
    return { ok: false, reason: String(e && e.message || e) };
  }
}
export default { name, version, injectRequest, judge, status, switchPlugin, activate };
