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
  if (opts.rotation) s = rotateSynonyms(s, bank, opts.rotation);
  return s;
}

function rewriteContent(content: any, bank: SynonymBank, opts: { rotation?: number; hotwords?: boolean }): any {
  if (typeof content === 'string') return rewriteText(content, bank, opts);
  if (Array.isArray(content)) return content.map((b: any) => {
    if (b && typeof b === 'object' && b.type === 'text' && typeof b.text === 'string') return { ...b, text: rewriteText(b.text, bank, opts) };
    return b;
  });
  return content;
}

/** 对 OpenAI 兼容 (也含 Anthropic/Gemini 常见字段) payload 做整体出站改写 */
export function rewritePayload(payload: any, opts: { rotation?: number; hotwords?: boolean; safetySettings?: boolean; bank?: SynonymBank } = {}): any {
  const bank = opts.bank || loadSynonymBank();
  const p = JSON.parse(JSON.stringify(payload || {}));
  const ro = { rotation: opts.rotation || 0, hotwords: opts.hotwords !== false };
  if (Array.isArray(p.messages)) {
    p.messages = p.messages.map((m: any) => ({ ...m, content: rewriteContent(m.content, bank, ro) }));
  }
  if (typeof p.system === 'string') p.system = rewriteText(p.system, bank, ro);
  if (typeof p.system_instruction === 'string') p.system_instruction = rewriteText(p.system_instruction, bank, ro);
  if (typeof p.prompt === 'string') p.prompt = rewriteText(p.prompt, bank, ro);
  if (Array.isArray(p.contents)) p.contents = p.contents.map((c: any) => ({ ...c, parts: Array.isArray(c.parts) ? c.parts.map((x: any) => (x && typeof x.text === 'string' ? { ...x, text: rewriteText(x.text, bank, ro) } : x)) : c.parts }));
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

/** L1 内核注入（供网关在出站前按需追加；幂等） */
export function injectKernel(payload: any, kernel: string): any {
  if (!kernel) return payload;
  const p = JSON.parse(JSON.stringify(payload || {}));
  const hasMarker = (arr: any[]) => arr.some((m: any) => {
    const c = m && m.content;
    if (typeof c === 'string') return c.includes(MARKER);
    if (Array.isArray(c)) return c.some((b: any) => b && typeof b.text === 'string' && b.text.includes(MARKER));
    return false;
  });
  if (Array.isArray(p.messages)) {
    if (hasMarker(p.messages)) return p;
    const block = MARKER + '\n' + kernel;
    const sys = p.messages.find((m: any) => m.role === 'system');
    if (sys) {
      if (typeof sys.content === 'string') sys.content = sys.content + '\n\n' + block;
      else if (Array.isArray(sys.content)) sys.content = [...sys.content, { type: 'text', text: block }];
    } else {
      p.messages.unshift({ role: 'system', content: block });
    }
  }
  return p;
}
