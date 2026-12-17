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

/** 在 messages 末尾追加一条 user 纠偏消息（不改原数组） */
export function appendRebuttal(payload: any, msg: string | null): any {
  if (!msg) return payload;
  if (!Array.isArray(payload.messages)) return payload;
  return { ...payload, messages: [...payload.messages, { role: 'user', content: msg }] };
}
