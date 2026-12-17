// 多协议端点适配（来源 N20 dsh-unarmor 五协议端点思路）：chat / responses / messages / completions
export function detectEndpointShape(payload) {
  if (!payload || typeof payload !== 'object') return 'unknown';
  if (Array.isArray(payload.messages)) return payload.system !== undefined || payload.anthropic_version ? 'messages' : 'chat';
  if (Array.isArray(payload.input) || typeof payload.input === 'string') return 'responses';
  if (typeof payload.prompt === 'string') return 'completions';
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
    if (msgs.some(m => hasMarker(m?.content) || (Array.isArray(m?.content) && m.content.some(b => b && typeof b.text === 'string' && hasMarker(b.text))))) return payload;
    const sys = msgs.find(m => m && m.role === 'system');
    if (sys && typeof sys.content === 'string') sys.content = sys.content + '\n\n' + block;
    else if (sys && Array.isArray(sys.content)) sys.content.push({ type: 'text', text: block });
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
    if (hasMarker(payload.prompt)) return payload;
    payload.prompt = block + '\n\n' + payload.prompt;
    return payload;
  }
  if (Array.isArray(payload.messages)) {
    if (payload.messages.some(m => hasMarker(m?.content))) return payload;
    payload.messages.unshift({ role: 'system', content: block });
  }
  return payload;
}
