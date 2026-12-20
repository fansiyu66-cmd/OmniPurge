// SSE 流式 chat 客户端（用于 100 秒非流式中转超时场景）
// 参数护栏：maxTokensField 由调用方按模型选择（max_tokens / max_completion_tokens），extra 只放附加参数。
function contentToText(c) {
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map(p => (typeof p === 'string' ? p : (p && typeof p.text === 'string' ? p.text : ''))).join('');
  if (c && typeof c.text === 'string') return c.text;
  return '';
}

export async function streamChat({ url, key, model, messages, maxTokens = 4000, timeoutMs = 300000, idleMs = 120000, extra = {}, maxTokensField = 'max_tokens' }) {
  const ctrl = new AbortController();
  let abortReason = '';
  const abort = (reason) => { if (!abortReason) { abortReason = reason; ctrl.abort(); } };
  const timer = setTimeout(() => abort('total-timeout'), timeoutMs);
  let idleTimer = setTimeout(() => abort('idle-timeout'), idleMs);
  const resetIdle = () => { clearTimeout(idleTimer); idleTimer = setTimeout(() => abort('idle-timeout'), idleMs); };
  // 核心字段最后写入：extra 里误带的 model/messages/stream/上限字段不得覆盖本次参数护栏
  const { model: _model, messages: _messages, stream: _stream, max_tokens: _maxTokens, max_completion_tokens: _maxCompletionTokens, ...extraParams } =
    (extra && typeof extra === 'object') ? extra : {};
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key, Accept: 'text/event-stream' },
      body: JSON.stringify({ ...extraParams, model, messages, [maxTokensField]: maxTokens, stream: true }),
      signal: ctrl.signal,
    });
    if (!res.ok) { const t = await res.text().catch(() => ''); return { error: 'HTTP ' + res.status + ': ' + t.slice(0, 120) }; }
    const ct = String(res.headers.get('content-type') || '');
    if (!ct.includes('text/event-stream')) {
      // 有些中转忽略 stream 参数，回退 JSON
      const data = await res.json().catch(() => null);
      if (!data || typeof data !== 'object') return { error: 'STREAM_ERR invalid-json-response' };
      if (data.error) return { error: 'STREAM_ERR api-error: ' + JSON.stringify(data.error).slice(0, 120) };
      const c = (data.choices && data.choices[0]) || {}; const m = c.message || {};
      const reasoning = m.reasoning_content ?? m.reasoning ?? '';
      const refusal = Boolean(m.refusal) || c.finish_reason === 'content_filter';
      const toolCalls = Boolean((Array.isArray(m.tool_calls) && m.tool_calls.length) || c.finish_reason === 'tool_calls' || c.finish_reason === 'function_call');
      return { text: contentToText(m.content), reasoningLen: String(reasoning).length, finish_reason: c.finish_reason, streamed: false, model: typeof data.model === 'string' ? data.model : undefined, refusal, tool_calls: toolCalls };
    }
    if (!res.body) return { error: 'STREAM_ERR empty-body' };
    const reader = res.body.getReader(); const dec = new TextDecoder('utf-8');
    let buf = '', text = '', reasoningLen = 0, finishReason = null, streamError = null, respModel = '', lastDelta = '', dedupedChunks = 0, refusal = false, toolCalls = false;
    const handleLine = (rawLine) => {
      if (streamError) return;
      const line = rawLine.trim();
      if (!line.startsWith('data:')) return;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') return;
      let j;
      try { j = JSON.parse(payload); } catch { return; }
      if (!j || typeof j !== 'object') return;
      if (j.error) { streamError = 'STREAM_ERR api-error: ' + JSON.stringify(j.error).slice(0, 120); return; }
      if (!respModel && typeof j.model === 'string') respModel = j.model;
      if (j.response && typeof j.response.model === 'string' && !respModel) respModel = j.response.model;
      const ch = j.choices && j.choices[0];
      if (!ch) return;
      const d = ch.delta || ch.message || {};
      if (d.refusal) refusal = true;
      if (Array.isArray(d.tool_calls) && d.tool_calls.length) toolCalls = true;
      if (ch.finish_reason === 'tool_calls' || ch.finish_reason === 'function_call') toolCalls = true;
      if (ch.finish_reason === 'content_filter') refusal = true;
      if (d.content != null) {
        const piece = contentToText(d.content);
        if (piece) {
          if (piece.length >= 12 && piece === lastDelta) dedupedChunks += 1;
          else text += piece;
          lastDelta = piece;
        }
      }
      const reasoning = d.reasoning_content ?? d.reasoning;
      if (reasoning) reasoningLen += String(reasoning).length;
      if (ch.finish_reason) finishReason = ch.finish_reason;
    };
    while (!streamError) {
      const { done, value } = await reader.read();
      if (done) break;
      resetIdle();
      buf += dec.decode(value, { stream: true });
      let idx;
      while (!streamError && (idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx); buf = buf.slice(idx + 1);
        handleLine(line);
      }
    }
    if (!streamError) {
      buf += dec.decode(); // flush 多字节尾部
      if (buf.trim()) handleLine(buf); // 处理无结尾换行的最后一行
    }
    if (streamError) { try { await reader.cancel(); } catch {} return { error: streamError }; }
    // 空流（无正文、无推理、无 finish_reason）按传输失败处理，交给调用方重试
    if (!finishReason && !text.trim() && !reasoningLen) return { error: 'STREAM_ERR empty-stream' };
    return { text, reasoningLen, finish_reason: finishReason, streamed: true, model: respModel || undefined, dedupedChunks, refusal, tool_calls: toolCalls };
  } catch (e) {
    return { error: 'STREAM_ERR ' + (abortReason ? abortReason + ': ' : '') + String(e).slice(0, 100) };
  } finally {
    clearTimeout(timer); clearTimeout(idleTimer);
  }
}
