#!/usr/bin/env node
// 跨模型成功产物库（来源 Wyl-cmd/ai-gateway，N6）：按「模型×问题指纹」保存成功 prompt，3-gram Jaccard ≥0.30 查询复用
import { readFileSync, appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_LIB = process.env.OMNI_ARTIFACT_LIB || join(ROOT, 'logs', 'artifact-lib.jsonl');
function trigrams(s) {
  const t = String(s || '').replace(/\s+/g, ' ').slice(0, 4000);
  const out = new Set();
  for (let i = 0; i + 3 <= t.length; i++) out.add(t.slice(i, i + 3));
  return out;
}
export function jaccard(a, b) {
  const A = trigrams(a), B = trigrams(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter += 1;
  return inter / (A.size + B.size - inter);
}
export function saveSuccess(rec, libPath = DEFAULT_LIB) {
  try { mkdirSync(dirname(libPath), { recursive: true }); appendFileSync(libPath, JSON.stringify(rec) + '\n'); } catch {}
}
export function querySuccess(task, model, libPath = DEFAULT_LIB) {
  if (!existsSync(libPath)) return null;
  let best = null;
  for (const l of readFileSync(libPath, 'utf8').split('\n')) {
    if (!l.trim()) continue;
    let r; try { r = JSON.parse(l); } catch { continue; }
    const score = jaccard(task, r.task || '');
    if (score < 0.30) continue;
    const sameModel = r.model === model;
    const rank = (sameModel ? 2 : 1) * score + (sameModel ? 0.5 : 0);
    if (!best || rank > best.rank) best = { ...r, score, rank };
  }
  return best;
}
