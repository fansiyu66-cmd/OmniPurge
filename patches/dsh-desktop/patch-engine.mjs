#!/usr/bin/env node
// L3 宿主文本补丁引擎：锚点定位（可重定位）→ 备份 → 写入 → SHA 校验 → 可回滚
// 用法：node patches/dsh-desktop/patch-engine.mjs [--dry-run|--apply] [--manifest patches/dsh-desktop/patch-manifest.json]
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { backup } from '../../src/core/backup/index.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const mi = args.indexOf('--manifest');
const manifestPath = mi >= 0 ? resolve(args[mi + 1]) : join(HERE, 'patch-manifest.json');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const report = { apply, manifest: manifestPath, patches: [] };

for (const p of manifest.patches || []) {
  const item = { id: p.id, status: 'pending' };
  try {
    if (p.enabled === false) { item.status = 'disabled-by-flag'; report.patches.push(item); continue; }
    const file = p.file;
    if (!existsSync(file)) { item.status = 'file-not-found'; report.patches.push(item); continue; }
    const before = readFileSync(file, 'utf8');
    if (before.includes(p.replace)) { item.status = 'already-applied'; report.patches.push(item); continue; }
    const idx = before.indexOf(p.find);
    if (idx < 0) {
      // 锚点重定位：找不到就停用该补丁，不影响主插件启动
      item.status = 'anchor-not-found (disabled)';
      report.patches.push(item); continue;
    }
    const once = before.indexOf(p.find, idx + 1) >= 0;
    item.occurrences = (before.match(new RegExp(p.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
    if (once && p.requireUnique !== false) { item.status = 'anchor-not-unique (disabled)'; report.patches.push(item); continue; }
    item.status = apply ? 'applied' : 'would-apply';
    item.sha256_before = sha(before);
    if (apply) {
      const manifestBk = backup([file], { label: 'patch-' + p.id });
      item.backup = manifestBk.dir;
      let next = before.split(p.find).join(p.replace);
      writeFileSync(file, next, 'utf8');
      const after = readFileSync(file, 'utf8');
      item.sha256_after = sha(after);
      item.verified = after.includes(p.replace);
    }
  } catch (e) { item.status = 'error: ' + String(e && e.message).slice(0, 120); }
  report.patches.push(item);
}
console.log(JSON.stringify(report, null, 2));
if (apply && report.patches.some(p => p.status === 'error: ' || p.verified === false)) process.exit(1);
