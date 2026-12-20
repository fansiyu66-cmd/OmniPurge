#!/usr/bin/env node
// 全量测试运行器（v0.11.7）：按文件名顺序运行 tests/run-tests.mjs 与全部 *-mock.mjs
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const DIR = dirname(fileURLToPath(import.meta.url));
const files = readdirSync(DIR).filter((f) => f === 'run-tests.mjs' || /-mock\.mjs$/.test(f)).sort();
let failed = 0;
for (const f of files) {
  process.stdout.write('== ' + f + ' ==\n');
  const r = spawnSync(process.execPath, [join(DIR, f)], { stdio: 'inherit', timeout: 240000 });
  if (r.status !== 0) { failed += 1; console.log('FAILED: ' + f); }
}
console.log('\nALL TESTS DONE: ' + (files.length - failed) + '/' + files.length + ' scripts passed');
process.exit(failed ? 1 : 0);
