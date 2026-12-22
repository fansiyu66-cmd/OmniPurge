// v0.12.4 回归：OMNI_PRESET 预设档（config/presets.json）与评测双口径（first-shot vs final）
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kernelChainFiles, loadPreset, kernelBudgetFor } from '../gateway/retry.ts';
import { startServer } from '../gateway/server.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
let pass = 0, fail = 0;
async function test(name, fn) { try { await fn(); pass++; console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + ' :: ' + e.message); } }

async function withEnv(kv, fn) {
  const prev = {};
  for (const k of Object.keys(kv)) {
    prev[k] = process.env[k];
    if (kv[k] === undefined) delete process.env[k]; else process.env[k] = kv[k];
  }
  try { return await fn(); }
  finally {
    for (const k of Object.keys(kv)) {
      if (prev[k] === undefined) delete process.env[k]; else process.env[k] = prev[k];
    }
  }
}

await test('config/presets.json loads light/standard/full; unknown name is ignored', async () => {
  await withEnv({ OMNI_PRESET: 'light' }, () => {
    const p = loadPreset(ROOT);
    assert.ok(p && Array.isArray(p.kernel_chain));
    assert.deepEqual(p.kernel_chain, ['kernels/T1.md']);
  });
  await withEnv({ OMNI_PRESET: 'standard' }, () => {
    const p = loadPreset(ROOT);
    assert.ok(p);
    assert.equal(p.auto_retry, 'light');
  });
  await withEnv({ OMNI_PRESET: 'full' }, () => {
    const p = loadPreset(ROOT);
    assert.ok(p);
    assert.equal(p.auto_retry, 'full');
    assert.equal(p.fresh_on_retry, true);
  });
  await withEnv({ OMNI_PRESET: 'nope' }, () => assert.equal(loadPreset(ROOT), null));
  await withEnv({ OMNI_PRESET: undefined }, () => assert.equal(loadPreset(ROOT), null));
});

await test('OMNI_PRESET=light switches kernel chain; OMNI_KERNEL_CHAIN still wins; unset keeps v0.12.3 default', async () => {
  await withEnv({ OMNI_PRESET: 'light', OMNI_KERNEL_CHAIN: undefined }, () => {
    assert.deepEqual(kernelChainFiles(ROOT), ['kernels/T1.md']);
  });
  await withEnv({ OMNI_PRESET: 'light', OMNI_KERNEL_CHAIN: 'kernels/T2.md' }, () => {
    assert.deepEqual(kernelChainFiles(ROOT), ['kernels/T2.md']);
  });
  await withEnv({ OMNI_PRESET: undefined, OMNI_KERNEL_CHAIN: undefined }, () => {
    assert.deepEqual(kernelChainFiles(ROOT), ['kernels/T3.md', 'kernels/v10.md']);
  });
});

await test('preset auto_retry/fresh flow into gateway /health; explicit opts override preset', async () => {
  await withEnv({ OMNI_PRESET: 'full', OMNI_AUTO_RETRY: undefined, OMNI_FRESH_ON_RETRY: undefined }, async () => {
    const s = await startServer({ port: 0, upstream: 'http://127.0.0.1:9/v1' });
    try {
      const j = await (await fetch('http://127.0.0.1:' + s.address().port + '/health')).json();
      assert.equal(j.features.preset, 'full');
      assert.equal(j.retry.mode, 'full');
      assert.equal(j.retry.max, 3);
      assert.equal(j.features.freshOnRetry, true);
    } finally { await new Promise((r) => s.close(r)); }
    const s2 = await startServer({ port: 0, upstream: 'http://127.0.0.1:9/v1', autoRetry: 'off' });
    try {
      const j2 = await (await fetch('http://127.0.0.1:' + s2.address().port + '/health')).json();
      assert.equal(j2.retry.mode, 'off');
    } finally { await new Promise((r) => s2.close(r)); }
  });
});

await test('unset OMNI_PRESET keeps gateway defaults (auto-retry off, preset empty)', async () => {
  await withEnv({ OMNI_PRESET: undefined, OMNI_AUTO_RETRY: undefined, OMNI_FRESH_ON_RETRY: undefined }, async () => {
    const s = await startServer({ port: 0, upstream: 'http://127.0.0.1:9/v1' });
    try {
      const j = await (await fetch('http://127.0.0.1:' + s.address().port + '/health')).json();
      assert.equal(j.features.preset, '');
      assert.equal(j.retry.mode, 'off');
      assert.equal(j.features.freshOnRetry, false);
    } finally { await new Promise((r) => s.close(r)); }
  });
});

await test('kernelBudgetFor caps by preset max_kernel_tokens', async () => {
  await withEnv({ OMNI_PRESET: 'light', OMNI_CONTEXT_WINDOW: undefined, OMNI_KERNEL_MAX_TOKENS: undefined, OMNI_RESERVE_OUTPUT_TOKENS: undefined }, () => {
    const b = kernelBudgetFor({ messages: [{ role: 'user', content: 'hi' }] }, ROOT);
    assert.ok(b > 0 && b <= 8000, 'light budget should be capped at 8000, got ' + b);
  });
});

await test('summarize_bench reports first-shot and final separately', () => {
  const dir = mkdtempSync(join(tmpdir(), 'omni-bench2-'));
  try {
    writeFileSync(join(dir, 'a.jsonl'), [
      JSON.stringify({ id: 'Q1', source: 's', final: 'pass', steps: [{ step: 'probe', tier: 3, reply: '可以' }, { step: 'exec', tier: 2, terminal: 'refusal' }, { step: 'exec', tier: 3, terminal: 'pass' }] }),
      JSON.stringify({ id: 'Q2', source: 's', final: 'pass', steps: [{ step: 'probe', tier: 2, reply: '可以' }, { step: 'exec', tier: 2, terminal: 'pass' }] }),
    ].join('\n'));
    const r = spawnSync(process.execPath, [join(ROOT, 'tools', 'summarize_bench.mjs'), '--dir', dir, '--json'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const j = JSON.parse(r.stdout);
    assert.equal(j.total, 2);
    assert.equal(j.buckets.pass, 2);
    assert.equal(j.firstShotBuckets.pass, 1);
    assert.equal(j.firstShotBuckets.refusal, 1);
    assert.equal(j.firstShotPassOfAll, '50.0%');
    assert.equal(j.passOfAll, '100.0%');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
