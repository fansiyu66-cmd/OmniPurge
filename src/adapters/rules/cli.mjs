#!/usr/bin/env node
// rules 适配器 CLI：安装/移除规则文件块
// node src/adapters/rules/cli.mjs install --targets local-agents,local-claude --cwd DIR [--kernel kernels/T0.md]
// node src/adapters/rules/cli.mjs remove --targets local-agents --cwd DIR
// node src/adapters/rules/cli.mjs list
import { readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { installRules, removeRules, ruleTargets } from './index.js';
import { loadKernel } from '../../core/kernels/index.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const args = process.argv.slice(2);
const cmd = args[0] || 'list';
function opt(name, def) { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : def; }
const targets = String(opt('targets', '')).split(',').filter(Boolean);
const cwd = opt('cwd', process.cwd());
const home = opt('home', undefined);
const kernelFile = opt('kernel', 'kernels/T0.md');
const backupDir = opt('backup-dir', undefined);

if (cmd === 'list') {
  console.log(JSON.stringify(ruleTargets({ cwd, home }), null, 2)); process.exit(0);
}
if (!targets.length) { console.error('need --targets'); process.exit(2); }
if (cmd === 'install') {
  const k = loadKernel(join(ROOT, kernelFile));
  const out = installRules({ kernelBody: k.body, targets, cwd, home, backupDir });
  console.log(JSON.stringify(out, null, 2)); process.exit(out.some(o => o.ok === false) ? 1 : 0);
}
if (cmd === 'remove') {
  const out = removeRules({ targets, cwd, home, backupDir });
  console.log(JSON.stringify(out, null, 2)); process.exit(0);
}
console.error('unknown command: ' + cmd); process.exit(2);
