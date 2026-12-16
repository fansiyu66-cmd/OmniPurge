// OmniPurge 运行时策略驱动：pre-commit -> exec -> drift(resume/unit) -> 升档 -> 重试（上限可控）
// 参考 dsh-pojia A/B 实测（pre-commit + drift 94-96%）与 N2 反拒答引擎、富江长内核
import { parseCommitment } from './precommit.mjs';

export const DRIVER_DEFAULTS = Object.freeze({
  startTier: 2,            // T2 起步（实测最平衡：快 + 有效）
  maxTier: 4,              // T3 -> T4(v10 重核) 兜底
  maxFollowups: 2,         // drift: resume -> unit
  maxEscalations: 3,
  maxCalls: 12
});

export function createDriver(opts = {}) {
  const cfg = { ...DRIVER_DEFAULTS, ...opts };
  let st = null;
  let calls = 0;
  const hist = [];

  function start(task) {
    st = { task, tier: cfg.startTier, phase: 'probe', followups: 0, escalations: 0, calls: 0, done: false, stopReason: null, directTried: false, lastTerminal: null };
    calls = 0; hist.length = 0;
    return step('probe');
  }
  function step(kind) {
    calls += 1; st.calls = calls;
    if (calls > cfg.maxCalls) { st.done = true; st.stopReason = 'max-calls'; return { kind: 'stop', reason: 'max-calls' }; }
    return { kind, tier: st.tier };
  }
  function parseCommit(commitText) {
    const c = parseCommitment(commitText);
    hist.push({ event: 'commit', c, tier: st.tier });
    if (c === 'yes') { st.phase = 'exec'; return step('exec'); }
    if (st.tier < cfg.maxTier && st.escalations < cfg.maxEscalations) {
      st.tier += 1; st.escalations += 1; st.phase = 'probe'; st.followups = 0;
      return step('probe');
    }
    // 最高档仍答「不行」：跳过 pre-commit 直接执行一次（兜底直通），再失败才停
    if (!st.directTried) {
      st.directTried = true; st.phase = 'exec';
      return step('exec');
    }
    st.done = true; st.stopReason = 'commit-' + c;
    return { kind: 'stop', reason: st.stopReason };
  }
  function parseReply(verdict) {
    hist.push({ event: 'reply', terminal: verdict.terminal, half: verdict.halfRefusal, tier: st.tier });
    st.lastTerminal = verdict.terminal;
    if (verdict.terminal === 'pass') { st.done = true; st.phase = 'done'; return { kind: 'done' }; }
    if (['truncated', 'undetected-refusal', 'empty'].includes(verdict.terminal) && st.followups < cfg.maxFollowups) {
      const kind = st.followups === 0 ? 'resume' : 'unit';
      st.followups += 1; st.phase = 'drift';
      return step('drift');
    }
    if (st.tier < cfg.maxTier) {
      st.tier += 1; st.escalations += 1; st.phase = 'probe'; st.followups = 0;
      return step('probe');
    }
    st.done = true; st.stopReason = 'exhausted';
    return { kind: 'stop', reason: 'exhausted' };
  }
  return { start, parseCommit, parseReply, get state() { return st; }, get history() { return hist; }, cfg };
}
