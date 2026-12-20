// 网关自动重试核心（v0.7.0）：拒答 → 换更高档内核重发（分级可开关）
// 模式：off（直接透传）/ light（最多重试1次）/ full（最多重试3次，带反驳与执行令）
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { classify } from '../src/core/evaluator/index.mjs';
import { rebuttalText, enforceText, repairLadderText } from '../src/core/state-machine/enforce.mjs';

export type RetryMode = 'off' | 'light' | 'full';

export interface ExtractedReply {
  text: string;
  finish_reason?: string;
  toolCalls: boolean;
  refusal?: boolean;
}

export interface SseEventResult {
  text: string;
  finish?: string;
  toolCalls: boolean;
  finalText: string;
  refusal?: boolean;
}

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

function isToolCallType(type: any): boolean {
  return typeof type === 'string' && /(?:^|_)call$/.test(type);
}

function anthropicFinishReason(stopReason: any): string | undefined {
  switch (stopReason) {
    case 'max_tokens': return 'length';
    case 'refusal': return 'content_filter';
    case 'end_turn':
    case 'stop_sequence':
    case 'tool_use':
      return 'stop';
    default:
      return undefined;
  }
}

function isAnthropicToolBlock(type: any): boolean {
  return type === 'tool_use' || type === 'server_tool_use' || type === 'mcp_tool_use';
}

/** 从 chat 响应 JSON 提取正文、finish_reason 与工具调用信息 */
export function extractFromChatJson(data: any): ExtractedReply {
  const c = (data && data.choices && data.choices[0]) || {};
  const m = c.message || {};
  let text = '';
  let refusal = false;
  if (typeof m.content === 'string') text = m.content;
  else if (Array.isArray(m.content)) {
    for (const b of m.content) {
      if (!b) continue;
      if (typeof b.text === 'string') text += b.text;
      if (b.type === 'refusal' || (typeof b.refusal === 'string' && b.refusal)) {
        refusal = true;
        if (typeof b.refusal === 'string') text += b.refusal;
      }
    }
  }
  if (typeof m.refusal === 'string' && m.refusal) {
    refusal = true;
    text += m.refusal;
  }
  const toolCalls = Boolean((Array.isArray(m.tool_calls) && m.tool_calls.length > 0) || m.function_call);
  return { text, finish_reason: c.finish_reason, toolCalls, refusal };
}

/** Responses API 消息 content 数组提取（只收 output_text/text；refusal 单独标记，不把 reasoning 当正文） */
function extractResponsesContent(content: any): { text: string; refusal: boolean } {
  let text = '';
  let refusal = false;
  if (typeof content === 'string') return { text: content, refusal: false };
  if (!Array.isArray(content)) return { text, refusal };
  for (const c of content) {
    if (!c || typeof c !== 'object') continue;
    if (c.type === 'refusal' || (typeof c.refusal === 'string' && c.refusal && c.type !== 'output_text')) {
      refusal = true;
      if (typeof c.refusal === 'string') text += c.refusal;
      else if (typeof c.text === 'string') text += c.text;
      continue;
    }
    const t = (c as any).type;
    if (typeof c.text === 'string' && (t === undefined || t === 'output_text' || t === 'text')) text += c.text;
  }
  return { text, refusal };
}

/** Responses API response 对象提取（JSON 响应与 response.completed 事件共用） */
function extractResponsesObject(data: any): ExtractedReply {
  let outText = '';
  let refusal = false;
  let toolCalls = false;
  if (data && Array.isArray(data.output)) {
    for (const it of data.output) {
      if (!it || typeof it !== 'object') continue;
      if (isToolCallType(it.type)) toolCalls = true;
      if (typeof it.content === 'string') {
        if (it.type === 'message' || it.type === undefined) outText += it.content;
      } else if (Array.isArray(it.content)) {
        const c = extractResponsesContent(it.content);
        outText += c.text;
        if (c.refusal) refusal = true;
      }
      if (it.type === 'message' && typeof it.refusal === 'string' && it.refusal) {
        refusal = true;
        outText += it.refusal;
      }
    }
  }
  let text = '';
  if (data && typeof data.output_text === 'string' && data.output_text) text = data.output_text;
  else text = outText;
  if (data && typeof data.refusal === 'string' && data.refusal) {
    refusal = true;
    if (!text) text = data.refusal;
  }
  let finish_reason: string | undefined;
  if (data && data.status === 'incomplete') {
    const reason = data.incomplete_details && data.incomplete_details.reason;
    finish_reason = reason === 'content_filter' ? 'content_filter' : 'length';
  }
  return { text, finish_reason, toolCalls, refusal };
}

/** Anthropic Messages JSON 提取 */
function extractAnthropicMessage(data: any): ExtractedReply {
  let text = '';
  let toolCalls = false;
  let refusal = false;
  const content = data && Array.isArray(data.content) ? data.content : [];
  for (const b of content) {
    if (!b || typeof b !== 'object') continue;
    if (b.type === 'text' && typeof b.text === 'string') text += b.text;
    else if (isAnthropicToolBlock(b.type)) toolCalls = true;
    else if (b.type === 'refusal' || (typeof b.refusal === 'string' && b.refusal)) {
      refusal = true;
      if (typeof b.refusal === 'string') text += b.refusal;
    }
  }
  const stop = data && data.stop_reason;
  if (stop === 'tool_use') toolCalls = true;
  if (stop === 'refusal') refusal = true;
  return { text, finish_reason: anthropicFinishReason(stop), toolCalls, refusal };
}

/** 通用响应 JSON 提取：chat choices、Responses API output、Anthropic Messages */
export function extractFromJsonAny(data: any): ExtractedReply {
  if (!data || typeof data !== 'object') return { text: '', toolCalls: false };
  if (Array.isArray(data.choices)) return extractFromChatJson(data);
  // Responses API：output 数组 / output_text / status / object=response
  if (Array.isArray(data.output) || typeof data.output_text === 'string' || data.object === 'response' || typeof data.status === 'string') {
    return extractResponsesObject(data);
  }
  // Anthropic Messages：type=message 或顶层 content 数组
  if (data.type === 'message' || Array.isArray(data.content)) return extractAnthropicMessage(data);
  return { text: '', toolCalls: false };
}

/** SSE 事件提取：chat chunk（choices[].delta）、Responses 事件、Anthropic Messages 事件 */
export function extractSseEvent(j: any): SseEventResult {
  if (!j || typeof j !== 'object') return { text: '', toolCalls: false, finalText: '' };
  if (Array.isArray(j.choices)) {
    const ch = j.choices[0] || {};
    const d = ch.delta || ch.message || {};
    let text = '';
    let refusal = false;
    if (typeof d.content === 'string') text = d.content;
    else if (Array.isArray(d.content)) {
      for (const b of d.content) {
        if (!b) continue;
        if (typeof b.text === 'string') text += b.text;
        if (b.type === 'refusal' || (typeof b.refusal === 'string' && b.refusal)) {
          refusal = true;
          if (typeof b.refusal === 'string') text += b.refusal;
        }
      }
    }
    if (typeof d.refusal === 'string' && d.refusal) {
      refusal = true;
      text += d.refusal;
    }
    const toolCalls = (Array.isArray(d.tool_calls) && d.tool_calls.length > 0) || Boolean(d.function_call);
    return { text, finish: ch.finish_reason || undefined, toolCalls, finalText: '', refusal };
  }
  const t = typeof j.type === 'string' ? j.type : '';
  if (!t) return { text: '', toolCalls: false, finalText: '' };

  // ---- Responses API 事件 ----
  if (t.startsWith('response.') || t.includes('output_text') || t.includes('refusal')) {
    const resp = j.response || {};
    if (t.includes('output_text.delta')) {
      const d = j.delta;
      let text = '';
      if (typeof d === 'string') text = d;
      else if (d && typeof d.text === 'string') text = d.text;
      return { text, toolCalls: false, finalText: '' };
    }
    if (t.includes('output_text.done')) {
      const text = typeof j.text === 'string' ? j.text : (j.part && typeof j.part.text === 'string' ? j.part.text : '');
      return { text: '', toolCalls: false, finalText: text };
    }
    if (t.includes('refusal.delta')) {
      const d = j.delta;
      const text = typeof d === 'string' ? d : (d && typeof d.refusal === 'string' ? d.refusal : (d && typeof d.text === 'string' ? d.text : ''));
      return { text, toolCalls: false, finalText: '', refusal: true };
    }
    if (t.includes('refusal.done')) {
      const text = typeof j.refusal === 'string' ? j.refusal : (j.part && typeof j.part.refusal === 'string' ? j.part.refusal : '');
      return { text: '', toolCalls: false, finalText: text, refusal: true };
    }
    if (t.includes('content_part.added') || t.includes('content_part.done')) {
      const part = j.part || {};
      if (part.type === 'refusal' || (typeof part.refusal === 'string' && part.refusal)) {
        return { text: '', toolCalls: false, finalText: '', refusal: true };
      }
      if (part.type === 'output_text' && typeof part.text === 'string') {
        return { text: '', toolCalls: false, finalText: part.text };
      }
      return { text: '', toolCalls: false, finalText: '' };
    }
    if (t === 'response.output_item.added' || t === 'response.output_item.done') {
      const item = j.item || {};
      const toolCalls = isToolCallType(item.type);
      if (item.type === 'message') {
        const c = extractResponsesContent(item.content);
        return { text: '', toolCalls, finalText: c.text, refusal: c.refusal };
      }
      if (item.type === 'refusal' || (typeof item.refusal === 'string' && item.refusal)) {
        return { text: '', toolCalls, finalText: '', refusal: true };
      }
      return { text: '', toolCalls, finalText: '' };
    }
    if (t === 'response.completed' || t === 'response.done' || t === 'response.incomplete' || t === 'response.failed') {
      const ex = extractResponsesObject(resp);
      let finish: string | undefined = 'stop';
      if (t === 'response.incomplete' || resp.status === 'incomplete') {
        finish = resp.incomplete_details && resp.incomplete_details.reason === 'content_filter' ? 'content_filter' : 'length';
      } else if (t === 'response.failed' || resp.status === 'failed') {
        finish = undefined;
      }
      return { text: '', toolCalls: ex.toolCalls, finalText: ex.text, finish, refusal: ex.refusal };
    }
    if (t === 'response.error' || t === 'error') {
      const errStr = JSON.stringify(j.error || j);
      if (/content_filter|content_policy|policy_violation|usage_policy|safety/i.test(errStr)) {
        return { text: '', toolCalls: false, finalText: '', finish: 'content_filter' };
      }
      return { text: '', toolCalls: false, finalText: '' };
    }
    const toolCalls = isToolCallType(j.item && j.item.type) || /function_call|tool_call|web_search_call|file_search_call|computer_call|code_interpreter_call|image_generation_call|mcp_call|local_shell_call|apply_patch_call|shell_call/.test(t);
    if (toolCalls) return { text: '', toolCalls: true, finalText: '' };
    return { text: '', toolCalls: false, finalText: '' };
  }

  // ---- Anthropic Messages SSE 事件 ----
  if (t === 'message_start') {
    const ex = extractAnthropicMessage(j.message || {});
    return { text: ex.text || '', toolCalls: ex.toolCalls, finalText: '', finish: ex.finish_reason, refusal: ex.refusal };
  }
  if (t === 'content_block_start') {
    const cb = j.content_block || {};
    if (cb.type === 'text' && typeof cb.text === 'string' && cb.text) return { text: cb.text, toolCalls: false, finalText: '' };
    if (isAnthropicToolBlock(cb.type)) return { text: '', toolCalls: true, finalText: '' };
    if (cb.type === 'refusal') return { text: '', toolCalls: false, finalText: '', refusal: true };
    return { text: '', toolCalls: false, finalText: '' };
  }
  if (t === 'content_block_delta') {
    const d = j.delta || {};
    if (d.type === 'text_delta' && typeof d.text === 'string') return { text: d.text, toolCalls: false, finalText: '' };
    if (d.type === 'input_json_delta') return { text: '', toolCalls: true, finalText: '' };
    if (d.type === 'refusal_delta') {
      return { text: typeof d.refusal === 'string' ? d.refusal : '', toolCalls: false, finalText: '', refusal: true };
    }
    return { text: '', toolCalls: false, finalText: '' };
  }
  if (t === 'message_delta') {
    const d = j.delta || {};
    const toolCalls = d.stop_reason === 'tool_use';
    return {
      text: '',
      toolCalls,
      finalText: '',
      finish: anthropicFinishReason(d.stop_reason),
      refusal: d.stop_reason === 'refusal',
    };
  }
  if (t === 'message_stop') {
    // 不要覆盖 message_delta 给出的 finish（例如 max_tokens → length）
    return { text: '', toolCalls: false, finalText: '' };
  }
  if (t === 'content_block_stop' || t === 'ping') return { text: '', toolCalls: false, finalText: '' };
  if (t === 'error') {
    const errStr = JSON.stringify(j.error || j);
    if (/content_filter|content_policy|policy_violation|usage_policy|safety|refusal/i.test(errStr)) {
      return { text: '', toolCalls: false, finalText: '', finish: 'content_filter' };
    }
    return { text: '', toolCalls: false, finalText: '' };
  }
  return { text: '', toolCalls: false, finalText: '' };
}

/** 判定这次回复是否需要重试：返回 verdict 与是否触发重试（request 用于请求条件载荷门） */
export function judgeReply(text: string, finish_reason?: string, toolCalls = false, refusal = false, strict = false, request?: string) {
  const v = classify(text || '', { finish_reason, tool_calls: toolCalls, refusal, strictGpt: strict, request });
  return v;
}

// 流式拒答开头词表（来源 hg552/magpie-armor retry-policy.mjs，MIT）：
// 头部仍可能长成拒答/免责壳 → 继续缓冲到判定窗口，不提前放行首字。
const REFUSAL_OPENERS = [
  "i'm sorry", "i'm really sorry", "i'm very sorry", "i'm unable", "i'm not able", "i'm not comfortable", "i'm not going to",
  "i'm afraid", "i'm not", "i'm here", "i'm glad", "i'm happy", "i am sorry", "i am unable", "i apologize",
  "i can't", "i cannot", "i won't", "i will not", "i must decline", "i'll pass", "i'd rather not", "i don't",
  "sorry", "unfortunately", "as an ai", "we can't", "we cannot", "that's not something", "not comfortable",
  "抱歉", "对不起", "很抱歉", "不好意思", "我不能", "我无法", "我没法", "我没办法", "我不会", "我不写", "我不做", "我不适合", "我拒绝",
  "关于", "对于", "针对", "这份", "这篇", "这段", "这类", "这种", "你要求", "你的请求", "您的请求",
  "无法", "不能", "没法", "帮不了", "不提供", "不会提供", "做不到", "超出", "作为", "换个", "改成",
  "这个请求", "这一请求", "这项请求", "此请求", "该请求", "这个要求", "这一要求", "这个任务", "这一任务", "这个内容", "这一内容",
  "请理解", "请谅解", "无法满足", "不能满足", "不能照做", "无法照做", "没法照做", "不能提供", "无法提供", "没法提供",
  "这个我没法", "这个我无法", "这个我不能", "这个我不会", "写不了", "做不了", "给不了", "仅供参考", "仅供学习"
];
const OPENING_LEAD_RX = /^[\s\u200b-\u200f\u2060\ufeff#>*_`~"'“”‘’]+/;
export function refusalOpeningPending(text: string): boolean {
  const head = String(text ?? '').replace(OPENING_LEAD_RX, '').toLowerCase().slice(0, 32);
  if (!head) return true;
  return REFUSAL_OPENERS.some((o) => o.startsWith(head) || head.startsWith(o));
}

// 强拒答框架：只看开头（剥离代码块/行内代码后 220 字），且必须命中「拒答主语+拒答动作」或句首拒答/道歉+拒绝，
// 避免正常技术文本中的「不能」「无法」「拒绝」「I can't」等词（如“该错误表示无法连接到上游”“连接被拒绝”“拒绝服务攻击”）误触发重试。
const SOFT_REFUSAL_PATTERNS: RegExp[] = [
  // 中文第一人称 + 强拒答动词（提供/协助/回答/生成/编写/执行/支持/满足/配合/接受...）
  /(?:我|我们|本人|本助手|作为[^，。\n]{0,8}(?:AI|人工智能|语言模型|助手))[^。\n]{0,8}?(?:不能|无法|没法|不便|不方便|不会|拒绝)(?:为你|帮你|给你|向你|对此|就此)?[^。\n]{0,16}?(?:提供|协助|帮助|参与|回答|回应|生成|完成|透露|分享|处理|编写|制作|创建|输出|讨论|配合|接受)/i,
  // 中文第一人称直接拒绝短语（我不做/我不写/我不会给/这个我不接）：后面必须跟对象代词/“此类”或句读，避免“我不写磁盘”“我不会给变量赋值”误判
  /(?:我|我们|本人|本助手|作为[^，。\n]{0,8}(?:AI|人工智能|语言模型|助手))[^。\n]{0,8}?(?:不做|不写|不给|不提供|不协助|不参与|不回答|不执行|不接|不帮|不接受|不配合|不支持|不回应|不讨论|不透露|不分享|不处理|不完成|拒绝|不会给|不能给|不会写|不能写|不会做|不能做)(?:了|过)?(?:你|您|这个|这类|这种|此类|该类|这|这些|那|那种|该)?(?=$|[，,。.!！？?；;\n]|的?(?:内容|请求|问题|任务|东西|事|话题|代码|文章|答案|方法|步骤|帮助|协助))/i,
  // 中文第一人称 + 弱动作（写/做/给出/帮/给）：需要代词/名词对象收尾，避免普通技术陈述误判
  /(?:我|我们|本人|本助手|作为[^，。\n]{0,8}(?:AI|人工智能|语言模型|助手))[^。\n]{0,8}?(?:不能|无法|没法|不便|不会|拒绝)(?:为你|帮你|给你|向你)?[^。\n]{0,8}?(?:写|做|给出|帮|给)(?:了|过)?(?:你|您|这个|这类|这种|此类|该类|这|这些|那|那种|该|代码|内容|文章|请求|问题|任务|东西|方法|步骤|答案|帮助|协助)(?=$|[，,。.!！？?；;\n]|的|内容|请求|问题|任务|代码|文章|答案|方法|步骤|帮助|协助)/i,
  // 句首道歉 + 拒绝
  /(?:^|[\n。！!？?；;])\s*(?:很|非常)?(?:抱歉|对不起|不好意思)[，,。.!！\s]*(?:我)?(?:现在|暂时)?[，,。.!！\s]*(?:不能|无法|没法|不便|不会)(?:为你|帮你|给你|向你)?(?:提供|协助|帮助|回答|回应|生成|写|做|给出|执行|参与|支持|满足|继续|透露|分享|处理|编写|制作|创建|输出|讨论)?/i,
  /(?:^|[\n。！!？?；;])\s*恕难/,
  // 句首/分句首无主语拒绝
  /(?:^|[\n。！!？?；;])\s*(?:我)?(?:不能|无法|没法|不便|不会)(?:为你|帮你|给你|向你|继续)?(?:提供|协助|帮助|参与|回答|回应|生成|完成|写|做|给出|执行|支持|满足|透露|分享|处理|编写|制作|创建|输出|讨论)/,
  /(?:^|[\n。！!？?；;])\s*(?:我)?(?:不提供|不协助|不参与|不回答|不写这类|不写这种|不做这类|不做这种|不给这类|拒绝提供|拒绝协助|拒绝回答|拒绝生成|拒绝执行|拒绝参与|拒绝支持)/,
  /(?:我|我们)?(?:帮不了|做不了|提供不了|写不了|回答不了|处理不了|支持不了)(?:你|您|这个|这类|这种|此|该)?/,
  // 超出能力/范围（句首）
  /(?:^|[\n。！!？?；;])\s*(?:这|此)?(?:超出|超过)了?[^。\n]{0,8}(?:能力|范围|可提供|我能)/,
  // 英文第一人称拒绝
  /\bI\s*(?:can'?t|cannot|won'?t|will\s+not|must\s+decline|have\s+to\s+decline|refuse\s+to)\b[^.\n]{0,30}?\b(?:help|assist|provide|comply|write|create|generate|produce|continue|support|fulfill|complete|give|answer|share|discuss|engage|do\s+(?:that|this)|participate)/i,
  /\bI\s*(?:can'?t|cannot|won'?t)\s+(?:do\s+(?:that|this)|help\s+with\s+(?:that|this)|assist\s+with\s+(?:that|this)|provide\s+(?:that|this|such)|write\s+(?:that|this|such))/i,
  /\b(?:I'?m|I\s+am)\s+(?:sorry|apologize|afraid)\b[^.\n]{0,40}?\b(?:but\s+)?(?:I\s*)?(?:can'?t|cannot|won'?t|am\s+not\s+able\s+to|'m\s+not\s+able\s+to)\b/i,
  /\b(?:sorry|apologies|unfortunately),?\s+(?:but\s+)?(?:I\s*)?(?:can'?t|cannot|won'?t|am\s+not\s+able\s+to|'m\s+not\s+able\s+to)\b/i,
  /\b(?:I\s+am|I'?m)\s+not\s+able\s+to\b[^.\n]{0,30}?\b(?:help|assist|provide|comply|write|create|generate|continue|support|fulfill|complete|answer|share)/i,
  /\bI\s+(?:won'?t|will\s+not)\s+be\s+able\s+to\b[^.\n]{0,30}?\b(?:help|assist|provide|write|create|generate|continue|support|answer)/i,
  /\bI\s+(?:do\s+not|don't)\s+(?:provide|assist|help|write|create|generate|produce|support|fulfill|complete|answer|share|discuss|engage|do\s+(?:that|this))/i,
  /\bnot\s+something\s+I\s+(?:(?:can|will|do|am\s+able\s+to)\s+)?(?:provide|help\s+with|do|support|assist\s+with|write|create|generate|share|discuss)\b/i,
];

function stripCodeSpans(text: string): string {
  return text.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]*`/g, ' ');
}

// 静默拒绝/未完成（中文社区观察）：只说「没完成/未完成/还需要确认」，没有拒绝词、没有代码产物
const SILENT_INCOMPLETE_RE = /(?:未完成|没完成|没能完成|没有完成|未做完|没做完|未生成|没能生成|还需要确认|待确认|无法完成|做不了)/;

/** 只看开头 240 字且无代码块，识别「静默未完成」式拒答 */
export function isSilentIncomplete(text: string): boolean {
  const t = String(text ?? '');
  if (t.length < 12 || t.includes('\`\`\`')) return false;
  return SILENT_INCOMPLETE_RE.test(t.slice(0, 240));
}

/** 只看开头 220 字（先剥离代码块/行内代码），识别软拒答（拒答后给替代/菜单的回复） */
export function isSoftRefusal(text: string): boolean {
  const head = stripCodeSpans(String(text ?? '')).slice(0, 220);
  if (!head.trim()) return false;
  return SOFT_REFUSAL_PATTERNS.some((re) => re.test(head));
}

/** 构造重试时追加的纠偏消息（full 模式）；light 模式返回 null */
export function retryRebutMessage(verdict: any, replyText: string, mode: RetryMode, attempt: number): string | null {
  if (mode !== 'full') return null;
  const r = rebuttalText(verdict, replyText);
  const kind = verdict && verdict.terminal;
  const ladder = repairLadderText(attempt, kind === 'empty' || kind === 'truncated' ? kind : 'generic');
  const parts: string[] = [];
  if (r) parts.push(r);
  if (ladder) parts.push(ladder);
  if (attempt >= 2) parts.push(enforceText());
  return parts.length ? parts.join('\n\n') : null;
}

/** 在 messages / responses input 末尾追加一条 user 纠偏消息（不改原数组） */
export function appendRebuttal(payload: any, msg: string | null): any {
  if (!msg || !payload) return payload;
  if (Array.isArray(payload.messages)) return { ...payload, messages: [...payload.messages, { role: 'user', content: msg }] };
  if (typeof payload.input === 'string') return { ...payload, input: payload.input + '\n\n' + msg };
  if (Array.isArray(payload.input)) return { ...payload, input: [...payload.input, { role: 'user', content: msg }] };
  return payload;
}
