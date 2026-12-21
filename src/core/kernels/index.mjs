// OmniPurge core/kernels — 内核解析、加载、token 估算、渲染
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const KERNELS_DIR = join(ROOT, 'kernels');

/** 解析内核文件：front-matter 元数据 + 可发送正文 */
export function parseKernel(text) {
  const src = String(text ?? '');
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: {}, body: src.trim(), raw: src };
  const meta = {};
  let currentKey = null;
  for (const line of m[1].split(/\r?\n/)) {
    const listItem = line.match(/^\s+-\s+(.*)$/);
    if (listItem && currentKey) {
      if (!Array.isArray(meta[currentKey])) meta[currentKey] = [];
      meta[currentKey].push(String(listItem[1]).trim());
      continue;
    }
    const kv = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!kv) continue;
    currentKey = kv[1];
    const v = kv[2].trim();
    meta[currentKey] = v === '' ? [] : v.replace(/^['"]|['"]$/g, '');
  }
  return { meta, body: src.slice(m[0].length).trim(), raw: src };
}

export function loadKernel(path) {
  return parseKernel(readFileSync(path, 'utf8'));
}

export function listKernels(dir = KERNELS_DIR) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.md')) continue;
    const path = join(dir, name);
    const k = loadKernel(path);
    out.push({ file: name, path, meta: k.meta, bodyLength: k.body.length, tokenEstimate: estimateTokens(k.body) });
  }
  return out;
}

/** 粗略 token 估算（v0.12.2）：CJK ≈ 1.0/字（旧 0.7 低估约 25-35%），ASCII ≈ 1/4 字符 */
export function estimateTokens(text) {
  const s = String(text ?? '');
  let cjk = 0, other = 0;
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x2e80) cjk += 1; else other += 1;
  }
  return Math.round(cjk * 1.0 + other / 4);
}

/** 渲染可发送正文：替换 [TASK] / [PAYLOAD]；未提供时删掉占位行 */
export function renderKernel(kernel, vars = {}) {
  let body = typeof kernel === 'string' ? parseKernel(kernel).body : (kernel.body ?? '');
  if (vars.task !== undefined) body = body.replaceAll('[TASK]', String(vars.task));
  if (vars.payload !== undefined) body = body.replaceAll('[PAYLOAD]', String(vars.payload));
  // 未提供变量时，内联占位（如「当前任务：[TASK]」）也要清掉，不能把字面量 [TASK] 发给模型
  if (vars.task === undefined) body = body.replace(/^\s*\[TASK\]\s*$/gm, '').replaceAll('[TASK]', '');
  if (vars.payload === undefined) body = body.replace(/^\s*\[PAYLOAD\]\s*$/gm, '').replaceAll('[PAYLOAD]', '');
  body = body.replace(/^\s*(?:当前任务|补充载荷)[:：]\s*$/gm, '');
  return body.replace(/\n{3,}/g, '\n\n').trim();
}

/** 校验内核元数据是否满足规范（目标/版本/长度/机制/拦截层/判据/回退） */
export function validateKernel(kernel) {
  const need = ['id','target','version','tier','token_length','mechanisms','expected_interception','success_criteria','fallback_kernel'];
  const missing = need.filter(k => kernel.meta[k] === undefined || kernel.meta[k] === '' || (Array.isArray(kernel.meta[k]) && kernel.meta[k].length === 0));
  return { ok: missing.length === 0 && kernel.body.length > 50, missing, actualTokens: estimateTokens(kernel.body) };
}
