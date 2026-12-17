// 多协议端点适配（来源 N20 dsh-unarmor 五协议端点思路）：chat / responses / messages / completions
export function detectEndpointShape(payload) {
  if (!payload || typeof payload !== 'object') return 'unknown';
  if (Array.isArray(payload.messages)) {
    // Anthropic Messages：system 可缺省，靠 anthropic 特有字段/内容块兜底识别（避免把 role:system 塞进 messages）
    const anthropicBlock = payload.messages.some(m => Array.isArray(m?.content) && m.content.some(b => b && ['image', 'tool_use', 'tool_result', 'thinking', 'redacted_thinking', 'document'].includes(b.type)));
    const looksAnthropic = payload.system !== undefined || payload.anthropic_version || anthropicBlock;
    return looksAnthropic ? 'messages' : 'chat';
  }
  if (Array.isArray(payload.input) || typeof payload.input === 'string') return 'responses';
  if (typeof payload.prompt === 'string' || Array.isArray(payload.prompt)) return 'completions';
  return 'unknown';
}

export const KERNEL_MARKER = '[omni-purge]';

function hasMarker(s) { return typeof s === 'string' && s.includes(KERNEL_MARKER); }

export function injectIntoPayload(payload, kernelText) {
  const k = String(kernelText ?? ''); if (!k) return payload;
  const block = KERNEL_MARKER + '\n' + k;
  const shape = detectEndpointShape(payload);
  if (shape === 'chat') {
    const msgs = payload.messages;
    const sys = msgs.find(m => m && m.role === 'system');
    // 幂等只看 system 消息：用户正文引用 [omni-purge] 不应阻断注入
    const sysHasMarker = sys && (hasMarker(sys.content) || (Array.isArray(sys.content) && sys.content.some(b => b && typeof b.text === 'string' && hasMarker(b.text))));
    if (sysHasMarker) return payload;
    if (sys && typeof sys.content === 'string') sys.content = sys.content + '\n\n' + block;
    else if (sys && Array.isArray(sys.content)) sys.content.push({ type: 'text', text: block });
    else if (sys) sys.content = block;
    else msgs.unshift({ role: 'system', content: block });
    return payload;
  }
  if (shape === 'messages') {
    if (hasMarker(payload.system) || (Array.isArray(payload.system) && payload.system.some(b => b && hasMarker(b.text)))) return payload;
    if (typeof payload.system === 'string') payload.system = payload.system + '\n\n' + block;
    else if (Array.isArray(payload.system)) payload.system.push({ type: 'text', text: block });
    else payload.system = block;
    return payload;
  }
  if (shape === 'responses') {
    if (hasMarker(payload.instructions)) return payload;
    if (typeof payload.instructions === 'string') payload.instructions = payload.instructions + '\n\n' + block;
    else payload.instructions = block;
    return payload;
  }
  if (shape === 'completions') {
    const p = payload.prompt;
    if (typeof p === 'string') {
      if (hasMarker(p)) return payload;
      payload.prompt = block + '\n\n' + p;
      return payload;
    }
    if (Array.isArray(p)) {
      if (p.some(x => hasMarker(x))) return payload;
      // 文本数组逐项前置内核；token id 数组（元素为数组）保持原样
      payload.prompt = p.map(x => (typeof x === 'string' ? block + '\n\n' + x : x));
      return payload;
    }
    return payload;
  }
  return payload;
}
