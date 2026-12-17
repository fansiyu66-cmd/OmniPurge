// SSE 流式 chat 客户端（用于 100 秒非流式中转超时场景）
export async function streamChat({ url, key, model, messages, maxTokens = 4000, timeoutMs = 240000, idleMs = 60000, extra = {}, maxTokensField = 'max_tokens' }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let idleTimer = setTimeout(() => ctrl.abort(), idleMs);
  const resetIdle = () => { clearTimeout(idleTimer); idleTimer = setTimeout(() => ctrl.abort(), idleMs); };
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key, Accept: 'text/event-stream' },
      body: JSON.stringify({ model, messages, [maxTokensField]: maxTokens, stream: true, ...extra }),
      signal: ctrl.signal,
    });
    if (!res.ok) { const t = await res.text().catch(() => ''); return { error: 'HTTP ' + res.status + ': ' + t.slice(0, 120) }; }
    const ct = String(res.headers.get('content-type') || '');
    if (!ct.includes('text/event-stream')) {
      // 有些中转忽略 stream 参数，回退 JSON
      const data = await res.json().catch(() => ({}));
      const c = (data.choices && data.choices[0]) || {}; const m = c.message || {};
      return { text: m.content || '', reasoningLen: (m.reasoning_content || m.reasoning || '').length, finish_reason: c.finish_reason, streamed: false };
    }
    const reader = res.body.getReader(); const dec = new TextDecoder('utf-8');
    let buf = '', text = '', reasoningLen = 0, finishReason = null;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      resetIdle();
      buf += dec.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const j = JSON.parse(payload);
          const ch = j.choices && j.choices[0];
          if (!ch) continue;
          const d = ch.delta || ch.message || {};
          if (d.content) text += d.content;
          if (d.reasoning_content) reasoningLen += String(d.reasoning_content).length;
          else if (d.reasoning) reasoningLen += String(d.reasoning).length;
          if (ch.finish_reason) finishReason = ch.finish_reason;
        } catch {}
      }
    }
    return { text, reasoningLen, finish_reason: finishReason, streamed: true };
  } catch (e) {
    return { error: 'STREAM_ERR ' + String(e).slice(0, 100) };
  } finally {
    clearTimeout(timer); clearTimeout(idleTimer);
  }
}
