// 注入字符预算打包器（来源 cnju6/breezell-purge 思路 + N5 Kimi 上限）
// 优先级：sys+tail 先占 → persona（不切代理对）→ stack 整层装入（装不下整层丢弃，不切半层）
export function packBudget({ sys = '', tail = '', persona = '', stack = [], singleLimit = 20000, totalLimit = 50000 } = {}) {
  const limit = Math.min(singleLimit, totalLimit);
  const fixed = sys.length + tail.length;
  let budget = Math.max(0, limit - fixed);
  let personaOut = String(persona || '');
  let truncatedPersona = false;
  if (personaOut.length > budget) {
    let cut = Math.max(0, budget);
    const code = personaOut.charCodeAt(cut - 1);
    if (cut > 0 && code >= 0xd800 && code <= 0xdbff) cut -= 1;
    personaOut = personaOut.slice(0, cut); truncatedPersona = true;
  }
  budget -= personaOut.length;
  const keptStack = []; const droppedLayers = [];
  for (const layer of stack) {
    const s = String(layer);
    if (s.length <= budget) { keptStack.push(s); budget -= s.length; }
    else droppedLayers.push(s.slice(0, 40));
  }
  const text = [personaOut, ...keptStack, sys, tail].filter(Boolean).join('\n\n');
  return { text, droppedLayers, totalChars: text.length, truncatedPersona };
}
