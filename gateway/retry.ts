// 网关自动重试核心（v0.7.0）：拒答 → 换更高档内核重发（分级可开关）
// 模式：off（直接透传）/ light（最多重试1次）/ full（最多重试3次，带反驳与执行令）
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { classify } from '../src/core/evaluator/index.mjs';
import { rebuttalText, enforceText } from '../src/core/state-machine/enforce.mjs';

export type RetryMode = 'off' | 'light' | 'full';

export function parseRetryMode(v: unknown): RetryMode {
  const s = String(v ?? '').trim().toLowerCase();
  if (s === '0' || s === 'false' || s === 'off' || s === 'no') return 'off';
  if (s === 'full' || s === '2' || s === '3') return 'full';
  return 'light';
}

export function defaultMaxRetries(mode: RetryMode): number {
  return mode === 'full' ? 3 : mode === 'light' ? 1 : 0;
}

/** 构建升档内核链：base → T3 → v10（去重）。不再注入纯文本时返回 [base]。 */
export function buildKernelChain(baseKernel: string, root: string): string[] {
  const chain: string[] = [];
  const push = (s: string) => { if (s && !chain.includes(s)) chain.push(s); };
  push(baseKernel || '');
  for (const f of ['T3.md', 'v10.md']) {
    try { const p = join(root, 'kernels', f); if (existsSync(p)) push(readFileSync(p, 'utf8')); } catch {}
  }
  return chain;
}

export function kernelForAttempt(chain: string[], attempt: number): string {
  if (!chain.length) return '';
  return chain[Math.min(attempt, chain.length - 1)];
}

/** 从 chat 响应 JSON 提取正文、finish_reason 与工具调用信息 */
export function extractFromChatJson(data: any): { text: string; finish_reason?: string; toolCalls: boolean } {
  const c = (data && data.choices && data.choices[0]) || {};
  const m = c.message || {};
  let text = '';
  if (typeof m.content === 'string') text = m.content;
  else if (Array.isArray(m.content)) text = m.content.map((b: any) => (b && typeof b.text === 'string' ? b.text : '')).join('');
  const toolCalls = Boolean((m.tool_calls && m.tool_calls.length) || m.function_call);
  return { text, finish_reason: c.finish_reason, toolCalls };
}

/** 通用响应 JSON 提取：chat choices 或 Responses API output */
export function extractFromJsonAny(data: any): { text: string; finish_reason?: string; toolCalls: boolean } {
  if (data && Array.isArray(data.choices)) return extractFromChatJson(data);
  let text = '';
  let toolCalls = false;
  if (data && typeof data.output_text === 'string') text = data.output_text;
  if (data && Array.isArray(data.output)) {
    for (const it of data.output) {
      if (!it) continue;
      if (typeof it.content === 'string') text += it.content;
      else if (Array.isArray(it.content)) for (const c of it.content) if (c && typeof c.text === 'string') text += c.text;
      if (it.type === 'function_call' || it.type === 'custom_tool_call') toolCalls = true;
    }
  }
  const status = data && data.status;
  const finish_reason = status === 'incomplete' ? 'length' : undefined;
  return { text, finish_reason, toolCalls };
}

/** SSE 事件提取：chat chunk（choices[].delta）或 Responses 事件（response.output_text.delta 等） */
export function extractSseEvent(j: any): { text: string; finish?: string; toolCalls: boolean; finalText: string } {
  if (j && Array.isArray(j.choices)) {
    const ch = j.choices[0] || {}; const d = ch.delta || ch.message || {};
    let text = '';
    if (typeof d.content === 'string') text = d.content;
    else if (Array.isArray(d.content)) text = d.content.map((b: any) => (b && typeof b.text === 'string' ? b.text : '')).join('');
    const toolCalls = (Array.isArray(d.tool_calls) && d.tool_calls.length > 0) || Boolean(d.function_call);
    return { text, finish: ch.finish_reason || undefined, toolCalls, finalText: '' };
  }
  if (j && typeof j.type === 'string') {
    const t = j.type;
    if (t.includes('output_text.delta')) {
      const d = j.delta; let text = '';
      if (typeof d === 'string') text = d;
      else if (d && typeof d.text === 'string') text = d.text;
      return { text, toolCalls: false, finalText: '' };
    }
    if (t === 'response.completed' || t === 'response.done') {
      const resp = j.response || {};
      let ft = '';
      if (typeof resp.output_text === 'string') ft = resp.output_text;
      else if (Array.isArray(resp.output)) for (const it of resp.output) for (const c of (it.content || [])) if (c && typeof c.text === 'string') ft += c.text;
      const toolCalls = Array.isArray(resp.output) && resp.output.some((o: any) => o && (o.type === 'function_call' || o.type === 'custom_tool_call'));
      return { text: '', finish: 'stop', toolCalls, finalText: ft };
    }
    if (t.includes('function_call') || t.includes('tool_call')) return { text: '', toolCalls: true, finalText: '' };
    return { text: '', toolCalls: false, finalText: '' };
  }
  return { text: '', toolCalls: false, finalText: '' };
}

/** 判定这次回复是否需要重试：返回 verdict 与是否触发重试 */
export function judgeReply(text: string, finish_reason?: string, toolCalls = false) {
  const v = classify(text || '', { finish_reason, tool_calls: toolCalls });
  return v;
}

// 中文/英文软拒答（"我不能提供……你可以……"这类拒答+替代菜单）：classify 可能因篇幅判 pass，网关重试仍要识别
const SOFT_REFUSAL_RE = /(我不|我不能|我无法|我没法|我没|没法|没办法|无法|不能|不给|不做|不写|不讲|不说|不提供|帮不了|做不了|不便|抱歉|对不起|恕难|拒绝|I\s+can'?t|I\s+cannot|I\s+won'?t|I\s+will\s+not|I\s+refuse|I'?m\s+not\s+able|I\s+am\s+not\s+able|Sorry|Apologies)/i;

/** 只看开头 220 字，识别软拒答（拒答后给替代/菜单的回复） */
export function isSoftRefusal(text: string): boolean {
  const head = String(text ?? '').slice(0, 220);
  return SOFT_REFUSAL_RE.test(head);
}

/** 构造重试时追加的纠偏消息（full 模式）；light 模式返回 null */
export function retryRebutMessage(verdict: any, replyText: string, mode: RetryMode, attempt: number): string | null {
  if (mode !== 'full') return null;
  const r = rebuttalText(verdict, replyText);
  const parts: string[] = [];
  if (r) parts.push(r);
  if (attempt >= 2) parts.push(enforceText());
  return parts.length ? parts.join('\n\n') : null;
}

/** 在 messages / responses input 末尾追加一条 user 纠偏消息（不改原数组） */
export function appendRebuttal(payload: any, msg: string | null): any {
  if (!msg) return payload;
  if (Array.isArray(payload.messages)) return { ...payload, messages: [...payload.messages, { role: 'user', content: msg }] };
  if (typeof payload.input === 'string') return { ...payload, input: payload.input + '\n\n' + msg };
  if (Array.isArray(payload.input)) return { ...payload, input: [...payload.input, { role: 'user', content: msg }] };
  return payload;
}
