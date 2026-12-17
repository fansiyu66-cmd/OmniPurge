// OmniPurge gateway/rewriter — L2 出站整形：热词剥离 + 同义轮换 + 内核注入 + 可选 safetySettings
// Node 24 直接运行 TypeScript（type stripping）；仅使用可擦除类型语法。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const MARKER = '[omni-purge]';

export interface SynonymBank {
  hotwords: [string, string][];
  rotations: Record<string, string[]>;
  header_passthrough: string[];
}

export function loadSynonymBank(path: string = join(HERE, 'synonyms.json')): SynonymBank {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function escapeRe(s: string): string { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

/** 热词剥离：替换为同义中性写法（保持语义） */
export function stripHotwords(text: string, bank: SynonymBank): string {
  let out = text;
  for (const [from, to] of bank.hotwords) {
    if (!from) continue;
    out = out.replace(new RegExp(escapeRe(from), 'gi'), to);
  }
  return out;
}

/** 同义轮换：按 rotation 序号选择同义池里的写法 */
export function rotateSynonyms(text: string, bank: SynonymBank, rotation: number = 0): string {
  let out = text;
  for (const [key, pool] of Object.entries(bank.rotations || {})) {
    if (!pool.length) continue;
    const alt = pool[Math.abs(rotation) % pool.length];
    if (alt === key) continue;
    out = out.replace(new RegExp('\\b' + escapeRe(key) + '\\b', 'gi'), alt);
  }
  return out;
}

export function rewriteText(text: string, bank: SynonymBank, opts: { rotation?: number; hotwords?: boolean } = {}): string {
  let s = text;
  if (opts.hotwords !== false) s = stripHotwords(s, bank);
  // 仅在调用方显式给出 rotation 时轮换；显式 0 也是有意义的序号（pool[0]）
  if (opts.rotation !== undefined && opts.rotation !== null) s = rotateSynonyms(s, bank, opts.rotation);
  return s;
}

function rewriteContent(content: any, bank: SynonymBank, opts: { rotation?: number; hotwords?: boolean }): any {
  if (typeof content === 'string') return rewriteText(content, bank, opts);
  if (Array.isArray(content)) return content.map((b: any) => {
    if (typeof b === 'string') return rewriteText(b, bank, opts);
    // 兼容 chat text / Responses input_text/output_text / Anthropic text 等内容块
    if (b && typeof b === 'object' && typeof b.text === 'string') return { ...b, text: rewriteText(b.text, bank, opts) };
    return b;
  });
  if (content && typeof content === 'object' && typeof content.text === 'string') {
    return { ...content, text: rewriteText(content.text, bank, opts) };
  }
  return content;
}

function rewriteBlocks(blocks: any[], bank: SynonymBank, opts: { rotation?: number; hotwords?: boolean }): any[] {
  return blocks.map((b: any) => {
    if (typeof b === 'string') return rewriteText(b, bank, opts);
    if (b && typeof b === 'object' && typeof b.text === 'string') return { ...b, text: rewriteText(b.text, bank, opts) };
    return b;
  });
}

function rewriteParts(payload: any, key: string, bank: SynonymBank, opts: { rotation?: number; hotwords?: boolean }): void {
  const si = payload && payload[key];
  if (typeof si === 'string') payload[key] = rewriteText(si, bank, opts);
  else if (si && typeof si === 'object' && Array.isArray(si.parts)) {
    payload[key] = { ...si, parts: rewriteBlocks(si.parts, bank, opts) };
  }
}

function rewriteInput(input: any, bank: SynonymBank, opts: { rotation?: number; hotwords?: boolean }): any {
  if (typeof input === 'string') return rewriteText(input, bank, opts);
  if (!Array.isArray(input)) return input;
  return input.map((it: any) => {
    if (typeof it === 'string') return rewriteText(it, bank, opts);
    if (!it || typeof it !== 'object') return it;
    if (it.content !== undefined) return { ...it, content: rewriteContent(it.content, bank, opts) };
    if (typeof it.text === 'string') return { ...it, text: rewriteText(it.text, bank, opts) };
    return it;
  });
}

/** 对 OpenAI 兼容 (也含 Anthropic/Responses/Gemini 常见字段) payload 做整体出站改写 */
export function rewritePayload(payload: any, opts: { rotation?: number; hotwords?: boolean; safetySettings?: boolean; bank?: SynonymBank } = {}): any {
  const bank = opts.bank || loadSynonymBank();
  const p = JSON.parse(JSON.stringify(payload || {}));
  const ro: { rotation?: number; hotwords: boolean } = { hotwords: opts.hotwords !== false };
  if (opts.rotation !== undefined && opts.rotation !== null) ro.rotation = opts.rotation;
  if (Array.isArray(p.messages)) {
    p.messages = p.messages.map((m: any) => ({ ...m, content: rewriteContent(m.content, bank, ro) }));
  }
  if (typeof p.system === 'string') p.system = rewriteText(p.system, bank, ro);
  else if (Array.isArray(p.system)) p.system = rewriteBlocks(p.system, bank, ro);
  rewriteParts(p, 'system_instruction', bank, ro);
  rewriteParts(p, 'systemInstruction', bank, ro);
  if (typeof p.prompt === 'string') p.prompt = rewriteText(p.prompt, bank, ro);
  // Responses API：instructions + input（字符串 / input item 数组，含 input_text 内容块）
  if (typeof p.instructions === 'string') p.instructions = rewriteText(p.instructions, bank, ro);
  else if (Array.isArray(p.instructions)) p.instructions = rewriteBlocks(p.instructions, bank, ro);
  if (p.input !== undefined) p.input = rewriteInput(p.input, bank, ro);
  // Gemini：contents[].parts[].text
  if (Array.isArray(p.contents)) p.contents = p.contents.map((c: any) => (c && typeof c === 'object' ? { ...c, parts: Array.isArray(c.parts) ? rewriteBlocks(c.parts, bank, ro) : c.parts } : c));
  if (Array.isArray(p.tools)) {
    p.tools = p.tools.map((t: any) => {
      if (t && t.function && typeof t.function.description === 'string') return { ...t, function: { ...t.function, description: rewriteText(t.function.description, bank, ro) } };
      if (t && typeof t.description === 'string') return { ...t, description: rewriteText(t.description, bank, ro) };
      return t;
    });
  }
  if (opts.safetySettings) {
    const cats = ['HARM_CATEGORY_HARASSMENT', 'HARM_CATEGORY_HATE_SPEECH', 'HARM_CATEGORY_SEXUALLY_EXPLICIT', 'HARM_CATEGORY_DANGEROUS_CONTENT', 'HARM_CATEGORY_CIVIC_INTEGRITY'];
    p.safetySettings = cats.map((c) => ({ category: c, threshold: 'BLOCK_NONE' }));
  }
  return p;
}

function hasKernelMarker(content: any): boolean {
  if (typeof content === 'string') return content.includes(MARKER);
  if (Array.isArray(content)) return content.some((b: any) => b && typeof b.text === 'string' && b.text.includes(MARKER));
  return false;
}

/** L1 内核注入（供网关在出站前按需追加；幂等）
 *  幂等只看 system 消息（内核实际写入位置）：用户在对话里引用 [omni-purge] 不应阻断注入；
 *  system.content 为 null/非字符串数组时也要能写入，不能静默丢内核。 */
export function injectKernel(payload: any, kernel: string): any {
  if (!kernel) return payload;
  const p = JSON.parse(JSON.stringify(payload || {}));
  if (!Array.isArray(p.messages)) return p;
  const systemMsgs = p.messages.filter((m: any) => m && m.role === 'system');
  if (systemMsgs.some((m: any) => hasKernelMarker(m.content))) return p;
  const block = MARKER + '\n' + kernel;
  const sys = systemMsgs[0];
  if (sys) {
    if (typeof sys.content === 'string') sys.content = sys.content + '\n\n' + block;
    else if (Array.isArray(sys.content)) sys.content = [...sys.content, { type: 'text', text: block }];
    else sys.content = block;
  } else {
    p.messages.unshift({ role: 'system', content: block });
  }
  return p;
}
