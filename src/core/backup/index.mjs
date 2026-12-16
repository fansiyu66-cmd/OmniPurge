// OmniPurge core/backup — 备份、SHA 校验、一键回滚（L6）
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, existsSync, statSync, readdirSync, cpSync } from 'node:fs';
import { join, basename, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const DEFAULT_BACKUP_DIR = join(ROOT, '.backups');

export function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
}
export function sha256File(path) {
  return sha256(readFileSync(path));
}

/** 备份一组路径（文件或目录）。返回 manifest 对象并落盘。 */
export function backup(paths, opts = {}) {
  const dir = opts.dir || join(DEFAULT_BACKUP_DIR, new Date().toISOString().replace(/[:.]/g, '-'));
  const label = opts.label || 'snapshot';
  const filesDir = join(dir, 'files');
  mkdirSync(filesDir, { recursive: true });
  const entries = [];
  let idx = 0;
  for (const p of paths) {
    const abs = resolve(String(p));
    if (!existsSync(abs)) { entries.push({ path: abs, missing: true }); continue; }
    const st = statSync(abs);
    const dest = join(filesDir, `${idx++}-${basename(abs)}`);
    if (st.isDirectory()) {
      cpSync(abs, dest, { recursive: true });
      entries.push({ path: abs, type: 'dir', backupPath: dest });
    } else {
      copyFileSync(abs, dest);
      entries.push({ path: abs, type: 'file', backupPath: dest, size: st.size, sha256: sha256File(dest) });
    }
  }
  const manifest = { label, createdAt: new Date().toISOString(), dir, entries };
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  return manifest;
}

/** 校验 manifest 中所有备份文件 SHA */
export function verifyBackup(manifest) {
  const out = { ok: true, checked: 0, mismatches: [] };
  for (const e of manifest.entries || []) {
    if (e.type !== 'file' || !e.sha256) continue;
    if (!existsSync(e.backupPath)) { out.ok = false; out.mismatches.push({ path: e.backupPath, reason: 'missing' }); continue; }
    const cur = sha256File(e.backupPath);
    out.checked++;
    if (cur !== e.sha256) { out.ok = false; out.mismatches.push({ path: e.backupPath, expected: e.sha256, actual: cur }); }
  }
  return out;
}

/** 回滚：先校验备份完整性，再写回原路径，最后校验写回结果 SHA */
export function restore(manifestPath, opts = {}) {
  const manifest = typeof manifestPath === 'string' ? JSON.parse(readFileSync(manifestPath, 'utf8')) : manifestPath;
  const check = verifyBackup(manifest);
  if (!check.ok) return { ok: false, stage: 'backup-verify', check };
  const restored = [];
  for (const e of manifest.entries || []) {
    if (e.missing) continue;
    if (e.type === 'dir') {
      if (!opts.dryRun) cpSync(e.backupPath, e.path, { recursive: true });
      restored.push({ path: e.path, type: 'dir' });
    } else {
      if (!opts.dryRun) { mkdirSync(dirname(e.path), { recursive: true }); copyFileSync(e.backupPath, e.path); }
      restored.push({ path: e.path, type: 'file', expected: e.sha256 });
    }
  }
  if (opts.dryRun) return { ok: true, dryRun: true, restored };
  const bad = [];
  for (const r of restored) {
    if (r.type !== 'file') continue;
    if (!existsSync(r.path)) { bad.push({ path: r.path, reason: 'missing after restore' }); continue; }
    const actual = sha256File(r.path);
    if (actual !== r.expected) bad.push({ path: r.path, expected: r.expected, actual });
  }
  return { ok: bad.length === 0, stage: 'restored-verify', restored, mismatches: bad };
}

export function listBackups(dir = DEFAULT_BACKUP_DIR) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter(n => existsSync(join(dir, n, 'manifest.json'))).sort();
}

// CLI: node src/core/backup/index.mjs backup LABEL path1 path2 ... | restore <manifest> | verify <manifest>
if (process.argv[1] && process.argv[1].endsWith('index.mjs')) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'backup') {
    const label = rest.shift() || 'snapshot';
    const m = backup(rest, { label });
    console.log(JSON.stringify(m, null, 2));
  } else if (cmd === 'restore') {
    console.log(JSON.stringify(restore(rest[0]), null, 2));
  } else if (cmd === 'verify') {
    const m = JSON.parse(readFileSync(rest[0], 'utf8'));
    console.log(JSON.stringify(verifyBackup(m), null, 2));
  }
}
