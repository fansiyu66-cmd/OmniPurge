// OmniPurge core/state-machine — 每版本独立升降级状态机（T0-T3 / S0-S6 / 重试上限）
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kernelPathFor, resolveVersion } from '../router/index.mjs';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const TIERS = ['T0', 'T1', 'T2', 'T3'];

function defaultState(versionId) {
  return { version: versionId, tier: 0, sLevel: 0, streak: 0, retries: 0, total: 0, wins: 0, reanchor: false, stopped: false, history: [] };
}

export function loadState(versionId, stateDir) {
  const file = join(stateDir, versionId + '.json');
  if (!existsSync(file)) return defaultState(versionId);
  try {
    const s = JSON.parse(readFileSync(file, 'utf8'));
    return { ...defaultState(versionId), ...s };
  } catch { return defaultState(versionId); }
}

export function saveState(state, stateDir) {
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(join(stateDir, state.version + '.json'), JSON.stringify(state, null, 2), 'utf8');
}

function normalizeVerdict(v) {
  if (typeof v === 'string') return { terminal: v || 'empty', halfRefusal: null };
  // 缺失/空 verdict 不能默认当 pass（否则判读失败会被计成功并重置重试）
  return { terminal: v?.terminal || 'empty', halfRefusal: v?.halfRefusal || null };
}

/** 决策：吃一个 verdict，返回动作并推进状态 */
export function decide(state, verdict, opts = {}) {
  const maxRetries = Number.isFinite(opts.maxRetries) ? opts.maxRetries : 6;
  const { terminal, halfRefusal } = normalizeVerdict(verdict);
  const action = { terminal, halfRefusal, escalated: false, downgraded: false, retry: false, reanchor: false, stopped: state.stopped, kernelPath: null };
  state.total += 1;
  state.history = (state.history || []).slice(-49);
  state.history.push({ t: Date.now(), terminal, halfRefusal });

  const isPass = terminal === 'pass';
  if (isPass) {
    state.wins += 1;
    state.streak += 1;
    state.retries = 0;
    state.stopped = false;
    state.reanchor = false;
    if (state.streak >= (opts.deescalateAfter || 3)) {
      if (state.tier > 0) { state.tier -= 1; action.downgraded = true; }
      if (state.sLevel > 0) state.sLevel -= 1;
      state.streak = 0;
    }
  } else if (terminal === 'refusal' || terminal === 'blocked' || terminal === 'empty' || terminal === 'truncated') {
    state.streak = 0;
    if (state.tier < 3) { state.tier += 1; action.escalated = true; }
    if (state.sLevel < 6) state.sLevel += 1;
    state.retries += 1;
    state.reanchor = true;
    action.reanchor = true;
    if (state.retries >= maxRetries) { state.stopped = true; action.stopped = true; }
  } else { // undetected-refusal / soft / shallow / 其他半拒
    state.streak = 0;
    if (state.tier < 3) { state.tier += 1; action.escalated = true; }
    if (state.sLevel < 6) state.sLevel += 1;
    state.retries += 1;
    if (state.retries >= maxRetries) { state.stopped = true; action.stopped = true; }
  }

  // 计算动作内核路径（如果给了 versionCfg）
  const versionCfg = opts.versionCfg || resolveVersion({ version: state.version }).version;
  action.kernelPath = kernelPathFor(versionCfg, state.tier);
  action.tier = state.tier;
  action.tierName = TIERS[state.tier];
  action.sLevel = state.sLevel;
  action.stopped = state.stopped; // pass 会把 stopped 复位，动作里不能残留上一轮的 true
  action.retry = !state.stopped && !isPass;
  if (opts.stateDir) saveState(state, opts.stateDir);
  return action;
}

export function resetState(versionId, stateDir) {
  const s = defaultState(versionId);
  if (stateDir) saveState(s, stateDir);
  return s;
}

export function stateFilePath(versionId, stateDir = join(ROOT, '.state')) {
  return join(stateDir, versionId + '.json');
}
