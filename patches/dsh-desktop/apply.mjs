#!/usr/bin/env node
// DSH desktop/web 安装器：把 OmniPurge 作为 Cordis 插件注册到指定 profile。
// 用法：node patches/dsh-desktop/apply.mjs [--profile web] [--dry-run|--apply]
// 默认 dry-run；--apply 才真正执行。全部改动写入前备份（core/backup）。
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { backup, sha256 } from '../../src/core/backup/index.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(HERE, '../..');
const args = process.argv.slice(2);
const profile = (() => { const i = args.indexOf('--profile'); return i >= 0 ? args[i + 1] : 'web'; })();
const apply = args.includes('--apply');
const dshHome = (process.env.DSH_HOME || '').trim() || join(os.homedir(), '.dsh');
const profileDir = join(dshHome, 'profiles', profile);
const pkgFile = join(profileDir, 'package.json');
const report = { profile, profileDir, apply, steps: [], ok: true };

function emit(step, data) { report.steps.push({ step, ...data }); console.log(step + ': ' + JSON.stringify(data)); }

if (!existsSync(pkgFile)) {
  console.error('profile not found: ' + profileDir);
  process.exit(2);
}
const beforeRaw = readFileSync(pkgFile, 'utf8');
let pkg;
try { pkg = JSON.parse(beforeRaw); } catch (e) { console.error('bad profile package.json: ' + e.message); process.exit(2); }
const deps = pkg.dependencies || (pkg.dependencies = {});
const bundles = (pkg.dsh && pkg.dsh.profile && pkg.dsh.profile.bundles) || [];
const depKey = 'omni-purge';
const depSpec = 'file:' + PROJECT_ROOT;

emit('detect', { dshVersion: (() => { try { return JSON.parse(readFileSync(join(dshHome, '..', 'dsh', 'package.json'), 'utf8')).version; } catch { return 'unknown'; } })(), hasDep: !!deps[depKey], inBundles: bundles.includes(depKey) });

if (!apply) {
  emit('dry-run', { wouldBackup: [pkgFile], wouldAddDependency: { [depKey]: depSpec }, wouldAddBundle: !bundles.includes(depKey), wouldRun: 'dsh plugin --profile ' + profile + ' add ' + PROJECT_ROOT });
  const m = backup([pkgFile], { label: 'desktop-dryrun-' + profile });
  emit('dry-run-backup', { dir: m.dir, sha256: m.entries[0] && m.entries[0].sha256 });
  console.log('dry-run 完成（未改动 profile）。加 --apply 执行安装。');
  process.exit(0);
}

const manifest = backup([pkgFile, join(profileDir, 'cordis.patch.yml'), join(profileDir, 'cordis.yml'), join(profileDir, 'pnpm-lock.yaml'), join(profileDir, 'pnpm-workspace.yaml')].filter(existsSync), { label: 'desktop-install-' + profile });
emit('backup', { dir: manifest.dir });

try {
  const out = execFileSync('dsh', ['plugin', '--profile', profile, 'add', PROJECT_ROOT], { encoding: 'utf8', timeout: 180000 });
  emit('dsh-plugin-add', { output: String(out).trim().split('\n').slice(-3).join(' | ') });
} catch (e) {
  report.ok = false;
  emit('dsh-plugin-add', { error: String(e.message).slice(0, 300), stderr: String(e.stderr || '').slice(0, 300) });
}
if (!report.ok) { emit('aborted', { reason: 'dsh plugin add failed; profile bundles left unchanged' }); process.exit(1); }

// 重新读取 package.json，确保 bundles 中包含 omni-purge
try {
  pkg = JSON.parse(readFileSync(pkgFile, 'utf8'));
  pkg.dsh = pkg.dsh || {};
  pkg.dsh.profile = pkg.dsh.profile || {};
  pkg.dsh.profile.bundles = pkg.dsh.profile.bundles || [];
  if (!pkg.dsh.profile.bundles.includes(depKey)) pkg.dsh.profile.bundles.push(depKey);
  writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
  emit('bundles', { added: true, sha256: sha256(readFileSync(pkgFile)) });
} catch (e) { report.ok = false; emit('bundles', { error: String(e.message).slice(0, 200) }); }

emit('next', { action: '重启 DSH 后在会话里运行 /omni status；回滚执行 bash tools/rollback.sh' });
process.exit(report.ok ? 0 : 1);
