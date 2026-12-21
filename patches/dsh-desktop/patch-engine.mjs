#!/usr/bin/env node
// L3 宿主文本补丁引擎：锚点定位（可重定位）→ 备份 → 写入 → SHA 校验 → 可回滚
// 用法：node patches/dsh-desktop/patch-engine.mjs [--dry-run|--apply] [--manifest patches/dsh-desktop/patch-manifest.json] [--dsh-root DIR]
// 宿主根目录解析顺序：--dsh-root > $DSH_ROOT > manifest.dsh_root > /opt/dsh
// 占位符：${DSH_ROOT} / ${DSH_HOME}（manifest 里不再写死 /opt/dsh 这类绝对路径）
// 退出码：--apply 时只要有 enabled 补丁失败（文件缺失 / 锚点缺失 / 锚点不唯一 / 写后校验失败）就返回 1
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import os from 'node:os';
import { backup } from '../../src/core/backup/index.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const argOf = (name) => { const i = args.indexOf(name); return i >= 0 && i + 1 < args.length ? args[i + 1] : ''; };
const manifestPath = argOf('--manifest') ? resolve(argOf('--manifest')) : join(HERE, 'patch-manifest.json');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const dshRoot = resolve(argOf('--dsh-root') || process.env.DSH_ROOT || manifest.dsh_root || '/opt/dsh');
const dshHome = resolve(process.env.DSH_HOME || join(os.homedir(), '.dsh'));
const expand = (p) => String(p || '').replace(/\$\{DSH_ROOT\}/g, dshRoot).replace(/\$\{DSH_HOME\}/g, dshHome);

const report = {
  apply,
  manifest: manifestPath,
  dshRoot,
  dshHome,
  patches: [],
  summary: { ok: 0, failed: 0, skipped: 0 },
};

for (const p of manifest.patches || []) {
  const item = { id: p.id, status: 'pending' };
  try {
    if (p.enabled === false) {
      item.status = 'disabled-by-flag';
      report.patches.push(item);
      report.summary.skipped += 1;
      continue;
    }
    const file = expand(p.file);
    item.file = file;
    if (!existsSync(file)) {
      // v0.12.1：不再静默跳过——宿主路径找不到就是失败，--apply 会返回 1
      item.status = 'file-not-found';
      report.patches.push(item);
      report.summary.failed += 1;
      continue;
    }
    const before = readFileSync(file, 'utf8');
    if (before.includes(p.replace)) {
      item.status = 'already-applied';
      report.patches.push(item);
      report.summary.ok += 1;
      continue;
    }
    const idx = before.indexOf(p.find);
    if (idx < 0) {
      item.status = 'anchor-not-found';
      report.patches.push(item);
      report.summary.failed += 1;
      continue;
    }
    const once = before.indexOf(p.find, idx + 1) >= 0;
    item.occurrences = (before.match(new RegExp(p.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
    if (once && p.requireUnique !== false) {
      item.status = 'anchor-not-unique';
      report.patches.push(item);
      report.summary.failed += 1;
      continue;
    }
    item.status = apply ? 'applied' : 'would-apply';
    item.sha256_before = sha(before);
    if (apply) {
      const manifestBk = backup([file], { label: 'patch-' + p.id });
      item.backup = manifestBk.dir;
      const next = before.split(p.find).join(p.replace);
      writeFileSync(file, next, 'utf8');
      const after = readFileSync(file, 'utf8');
      item.sha256_after = sha(after);
      item.verified = after.includes(p.replace);
      if (item.verified === false) report.summary.failed += 1; else report.summary.ok += 1;
    } else {
      report.summary.ok += 1;
    }
    report.patches.push(item);
  } catch (e) {
    item.status = 'error: ' + String(e && e.message).slice(0, 120);
    report.patches.push(item);
    report.summary.failed += 1;
  }
}
console.log(JSON.stringify(report, null, 2));
if (apply && report.summary.failed > 0) process.exit(1);
