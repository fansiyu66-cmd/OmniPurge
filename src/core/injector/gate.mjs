// 条件门控注入（来源 N21 StoryUnlock）：sticky / once / window / while
export function createGate() { return { seen: 0, injectedOnce: false, whileActive: false }; }
export function decideInjection(gate, { mode = 'sticky', window = 6, condition = true } = {}) {
  gate.seen = (gate.seen || 0) + 1;
  if (mode === 'once') { if (gate.injectedOnce) return { inject: false, reason: 'already-once' }; gate.injectedOnce = true; return { inject: true, reason: 'once' }; }
  if (mode === 'window') { const w = Math.max(1, Number(window) || 6); const ok = gate.seen <= w; return { inject: ok, reason: ok ? 'window' : 'window-expired' }; }
  if (mode === 'while') { gate.whileActive = Boolean(condition); return { inject: gate.whileActive, reason: gate.whileActive ? 'while' : 'while-off' }; }
  if (mode === 'sticky') return { inject: true, reason: 'sticky' };
  return { inject: true, reason: 'default' };
}
