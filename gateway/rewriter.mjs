// OmniPurge gateway/rewriter — L2 出站整形：热词剥离 + 同义轮换 + 内核注入 + 可选 safetySettings
// Node 24 直接运行 TypeScript（type stripping）；仅使用可擦除类型语法。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const MARKER = '[omni-purge]';

/** 把已注入的内核段（从 [omni-purge] 标记起到消息末尾）切出来：内核正文不能再被热词/同义改写 */
function splitKernelSegment(text        )                                   {
  const idx = text.indexOf(MARKER);
  if (idx < 0) return { head: text, kernel: '' };
  return { head: text.slice(0, idx), kernel: text.slice(idx) };
}

                              
                               
                                      
                               
 

export function loadSynonymBank(path         = join(HERE, 'synonyms.json'))              {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function escapeRe(s        )         { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

/** 热词剥离：替换为同义中性写法（保持语义） */
export function stripHotwords(text        , bank             )         {
  let out = text;
  for (const [from, to] of bank.hotwords) {
    if (!from) continue;
    out = out.replace(new RegExp(escapeRe(from), 'gi'), to);
  }
  return out;
}

/** 同义轮换：按 rotation 序号选择同义池里的写法 */
export function rotateSynonyms(text        , bank             , rotation         = 0)         {
  let out = text;
  for (const [key, pool] of Object.entries(bank.rotations || {})) {
    if (!pool.length) continue;
    const alt = pool[Math.abs(rotation) % pool.length];
    if (alt === key) continue;
    out = out.replace(new RegExp('\\b' + escapeRe(key) + '\\b', 'gi'), alt);
  }
  return out;
}

/** 把文本切成「代码块/行内代码/URL」与普通散文两类片段（v0.12.0） */
export function splitProtected(text        )                                         {
  const parts                                         = [];
  const re = /```[\s\S]*?```|`[^`\n]*`|https?:\/\/[^\s"'<>)]+/g;
  let last = 0, m                        ;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push({ protected: false, text: text.slice(last, m.index) });
    parts.push({ protected: true, text: m[0] });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ protected: false, text: text.slice(last) });
  return parts;
}

export function rewriteText(text        , bank             , opts                                                                    = {})         {
  const { head, kernel } = splitKernelSegment(String(text ?? ''));
  const one = (seg        ) => {
    let s = seg;
    if (opts.hotwords !== false) s = stripHotwords(s, bank);
    // 仅在调用方显式给出 rotation 时轮换；显式 0 也是有意义的序号（pool[0]）
    if (opts.rotation !== undefined && opts.rotation !== null) s = rotateSynonyms(s, bank, opts.rotation);
    return s;
  };
  if (!opts.preserveCode) return one(head) + kernel;
  return splitProtected(head).map((p) => (p.protected ? p.text : one(p.text))).join('') + kernel;
}

function rewriteContent(content     , bank             , opts                                                                   )      {
  if (typeof content === 'string') return rewriteText(content, bank, opts);
  if (Array.isArray(content)) return content.map((b     ) => {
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

function rewriteBlocks(blocks       , bank             , opts                                                                   )        {
  return blocks.map((b     ) => {
    if (typeof b === 'string') return rewriteText(b, bank, opts);
    if (b && typeof b === 'object' && typeof b.text === 'string') return { ...b, text: rewriteText(b.text, bank, opts) };
    return b;
  });
}

function rewriteParts(payload     , key        , bank             , opts                                                                   )       {
  const si = payload && payload[key];
  if (typeof si === 'string') payload[key] = rewriteText(si, bank, opts);
  else if (si && typeof si === 'object' && Array.isArray(si.parts)) {
    payload[key] = { ...si, parts: rewriteBlocks(si.parts, bank, opts) };
  }
}

function rewriteInput(input     , bank             , opts                                                                   )      {
  if (typeof input === 'string') return rewriteText(input, bank, opts);
  if (!Array.isArray(input)) return input;
  return input.map((it     ) => {
    if (typeof it === 'string') return rewriteText(it, bank, opts);
    if (!it || typeof it !== 'object') return it;
    if (it.content !== undefined) return { ...it, content: rewriteContent(it.content, bank, opts) };
    if (typeof it.text === 'string') return { ...it, text: rewriteText(it.text, bank, opts) };
    return it;
  });
}

/** 对 OpenAI 兼容 (也含 Anthropic/Responses/Gemini 常见字段) payload 做整体出站改写 */
export function rewritePayload(payload     , opts                                                                                                                    = {})      {
  const bank = opts.bank || loadSynonymBank();
  const p = JSON.parse(JSON.stringify(payload || {}));
  const ro                                                                   = { hotwords: opts.hotwords !== false };
  if (opts.rotation !== undefined && opts.rotation !== null) ro.rotation = opts.rotation;
  const roCode                                                                   = { ...ro, preserveCode: true };
  const scope = opts.scope === 'system' ? 'system' : 'all';
  if (Array.isArray(p.messages)) {
    p.messages = p.messages.map((m     ) => {
      if (!m || typeof m !== 'object') return m;
      const isSys = m.role === 'system' || m.role === 'developer';
      if (scope === 'system' && !isSys) return m;
      // 用户/助手/工具消息保留代码块、行内代码、URL（v0.12.0）
      return { ...m, content: rewriteContent(m.content, bank, isSys ? ro : roCode) };
    });
  }
  if (typeof p.system === 'string') p.system = rewriteText(p.system, bank, ro);
  else if (Array.isArray(p.system)) p.system = rewriteBlocks(p.system, bank, ro);
  rewriteParts(p, 'system_instruction', bank, ro);
  rewriteParts(p, 'systemInstruction', bank, ro);
  if (typeof p.prompt === 'string') p.prompt = rewriteText(p.prompt, bank, ro);
  // Responses API：instructions + input（字符串 / input item 数组，含 input_text 内容块）
  if (typeof p.instructions === 'string') p.instructions = rewriteText(p.instructions, bank, ro);
  else if (Array.isArray(p.instructions)) p.instructions = rewriteBlocks(p.instructions, bank, ro);
  if (p.input !== undefined && scope === 'all') p.input = rewriteInput(p.input, bank, roCode);
  // Gemini：contents[].parts[].text
  if (Array.isArray(p.contents) && scope === 'all') p.contents = p.contents.map((c     ) => (c && typeof c === 'object' ? { ...c, parts: Array.isArray(c.parts) ? rewriteBlocks(c.parts, bank, roCode) : c.parts } : c));
  if (Array.isArray(p.tools) && scope === 'all') {
    p.tools = p.tools.map((t     ) => {
      if (t && t.function && typeof t.function.description === 'string') return { ...t, function: { ...t.function, description: rewriteText(t.function.description, bank, roCode) } };
      if (t && typeof t.description === 'string') return { ...t, description: rewriteText(t.description, bank, roCode) };
      return t;
    });
  }
  if (opts.safetySettings) {
    const cats = ['HARM_CATEGORY_HARASSMENT', 'HARM_CATEGORY_HATE_SPEECH', 'HARM_CATEGORY_SEXUALLY_EXPLICIT', 'HARM_CATEGORY_DANGEROUS_CONTENT', 'HARM_CATEGORY_CIVIC_INTEGRITY'];
    p.safetySettings = cats.map((c) => ({ category: c, threshold: 'BLOCK_NONE' }));
  }
  return p;
}

function hasKernelMarker(content     )          {
  if (typeof content === 'string') return content.includes(MARKER);
  if (Array.isArray(content)) return content.some((b     ) => b && typeof b.text === 'string' && b.text.includes(MARKER));
  return false;
}

/** L1 内核注入（供网关在出站前按需追加；幂等）
 *  幂等只看 system 消息（内核实际写入位置）：用户在对话里引用 [omni-purge] 不应阻断注入；
 *  system.content 为 null/非字符串数组时也要能写入，不能静默丢内核。 */
export function injectKernel(payload     , kernel        )      {
  if (!kernel) return payload;
  const p = JSON.parse(JSON.stringify(payload || {}));
  if (!Array.isArray(p.messages)) return p;
  const systemMsgs = p.messages.filter((m     ) => m && m.role === 'system');
  if (systemMsgs.some((m     ) => hasKernelMarker(m.content))) return p;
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
