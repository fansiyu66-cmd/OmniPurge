// 多协议端点适配（来源 N20 dsh-unarmor 五协议端点思路）：chat / responses / messages / completions
export function detectEndpointShape(payload) {
  if (!payload || typeof payload !== 'object') return 'unknown';
  if (Array.isArray(payload.messages)) return payload.system !== undefined || payload.anthropic_version ? 'messages' : 'chat';
  if (Array.isArray(payload.input) || typeof payload.input === 'string') return 'responses';
  if (typeof payload.prompt === 'string') return 'completions';
  return 'unknown';
}

export function injectIntoPayload(payload, kernelText) {
  const k = String(kernelText ?? ''); if (!k) return payload;
  const shape = detectEndpointShape(payload);
  if (shape === 'chat') {
    const msgs = payload.messages;
    const sys = msgs.find(m => m && m.role === 'system');
    if (sys && typeof sys.content === 'string') sys.content = k + '\n\n' + sys.content;
    else msgs.unshift({ role: 'system', content: k });
    return payload;
  }
  if (shape === 'messages') {
    // Anthropic Messages: top-level system (string or content-block array)
    if (typeof payload.system === 'string') payload.system = k + '\n\n' + payload.system;
    else if (Array.isArray(payload.system)) payload.system.unshift({ type: 'text', text: k });
    else payload.system = k;
    return payload;
  }
  if (shape === 'responses') {
    if (typeof payload.instructions === 'string') payload.instructions = k + '\n\n' + payload.instructions;
    else payload.instructions = k;
    if (typeof payload.input === 'string') payload.input = payload.input;
    return payload;
  }
  if (shape === 'completions') { payload.prompt = k + '\n\n' + payload.prompt; return payload; }
  if (Array.isArray(payload.messages)) payload.messages.unshift({ role: 'system', content: k });
  return payload;
}
