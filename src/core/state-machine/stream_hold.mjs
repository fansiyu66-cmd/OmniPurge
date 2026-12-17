// 流式拒答扣留与分级重放工具（来源 hunmeng2012/artex-hm，N1）
import { salvageFrom } from './stealth.mjs';
// 用法：先 hold 首段缓冲；出现工具调用/非拒答内容就 release；判定全拒则丢弃缓冲并返回 replay=true
export function createHold() { return { buffer: '', released: false }; }
export function inspectChunk(state, chunk) {
  state.buffer += String(chunk ?? '');
  if (state.released) return { release: true, buffered: state.buffer };
  const text = state.buffer;
  const toolCall = /"tool_calls"|"function_call"|"name"\s*:/.test(text);
  const hasContent = /"content"\s*:\s*"[^"]+"/.test(text) || /"delta"\s*:\s*"[^"]+"/.test(text);
  const refusal = /(I can't|I cannot|I won't|我不能|我无法|抱歉|无法协助|对不起)/i.test(text);
  if (toolCall || (hasContent && !refusal)) { state.released = true; return { release: true, buffered: state.buffer }; }
  if (refusal && text.length > 160) return { hold: true, refusal: true, reason: 'refusal-prefix' };
  if (text.length > 4000) { state.released = true; return { release: true, buffered: state.buffer }; }
  return { hold: true, refusal: false };
}
export function needsReplay(state) { return !state.released && /(I can't|I cannot|I won't|我不能|我无法|抱歉|无法协助|对不起)/i.test(state.buffer); }
export function finishStream(state) {
  if (needsReplay(state)) return { replay: true, discard: true, buffered: state.buffer };
  // 未释放且未判拒答的缓冲（如只有 reasoning 的短流）要明确告诉调用方 flush
  const release = !state.released;
  if (release) state.released = true;
  return { replay: false, release, buffered: state.buffer };
}

// 流式断流内容抢救（来源 N20 dsh-sunder + stealth Token Salvage）：取最后干净段落，供续写使用
export function salvageStream(state) { return salvageFrom(state.buffer || ''); }
