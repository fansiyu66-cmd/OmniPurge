#!/usr/bin/env node
// 生成 gateway/*.mjs（node_modules 内 Node 不对 .ts 做类型剥离；发布包通过 .mjs 加载）
import { stripTypeScriptTypes } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = ['server', 'retry', 'diagnostics', 'cloak', 'rewriter'];
for (const f of files) {
  let js = stripTypeScriptTypes(readFileSync(join(ROOT, 'gateway', f + '.ts'), 'utf8'), { mode: 'strip' });
  js = js.replace(/from ['"]\.\/(retry|diagnostics|rewriter|cloak)\.ts['"]/g, "from './$1.mjs'");
  writeFileSync(join(ROOT, 'gateway', f + '.mjs'), js, 'utf8');
  console.log('built gateway/' + f + '.mjs');
}
