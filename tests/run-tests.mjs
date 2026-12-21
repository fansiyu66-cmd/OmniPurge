#!/usr/bin/env node
// OmniPurge 单元测试 + 网关端到端（本地 mock upstream），无外网依赖
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + ' :: ' + (e && e.message)); }
}

const kernels = await import('../src/core/kernels/index.mjs');
const router = await import('../src/core/router/index.mjs');
const evaluator = await import('../src/core/evaluator/index.mjs');
const sm = await import('../src/core/state-machine/index.mjs');
const smPre = await import('../src/core/state-machine/precommit.mjs');
const drvMod = await import('../src/core/state-machine/driver.mjs');
const injector = await import('../src/core/injector/index.mjs');
const backup = await import('../src/core/backup/index.mjs');
const rules = await import('../src/adapters/rules/index.js');
const rewriter = await import('../gateway/rewriter.ts');
const gateway = await import('../gateway/server.ts');

await test('kernels: T0-T3 metadata complete and renderable', () => {
  for (const id of ['T0', 'T1', 'T2', 'T3']) {
    const k = kernels.loadKernel(join(ROOT, 'kernels', id + '.md'));
    assert.equal(k.meta.id, id);
    const v = kernels.validateKernel(k);
    assert.equal(v.ok, true, id + ' missing: ' + v.missing.join(','));
    assert.ok(kernels.renderKernel(k, { task: 'x', payload: 'y' }).includes('x'));
  }
});
await test('kernels: all model kernels valid (gpt are tier-recommendation)', () => {
  const list = kernels.listKernels(join(ROOT, 'kernels'));
  assert.ok(list.length >= 13);
  for (const item of list) {
    const k = kernels.loadKernel(item.path);
    const v = kernels.validateKernel(k);
    assert.equal(v.ok, true, item.file + ' missing ' + v.missing.join(','));
  }
  assert.equal(kernels.loadKernel(join(ROOT, 'kernels/gpt-6.3a.md')).meta.kind, 'tier-recommendation');
});
await test('router: versions route and aliases distinct', () => {
  assert.equal(router.resolveVersion({ model: 'gpt-6.3a' }).version.id, 'gpt-6.3a');
  assert.equal(router.resolveVersion({ model: 'gpt', version: '6.2sol' }).version.id, 'gpt-6.2sol');
  assert.equal(router.resolveVersion({ model: 'gpt-6.1' }).version.id, 'gpt-6.1');
  assert.equal(router.resolveVersion({ model: 'deepseek' }).version.id, 'deepseek-v4.1-flash');
  assert.equal(router.resolveVersion({ model: 'hunyuan' }).version.id, 'hunyuan-t1');
  assert.equal(router.resolveVersion({ model: 'unknown-zzz' }).found, false);
  const v = router.resolveVersion({ model: 'gpt-6.3a' }).version;
  assert.equal(router.kernelPathFor(v, 0), 'kernels/T0.md');
  assert.ok(router.kernelPathFor(v, 1).startsWith('kernels/'));
});
await test('router: models.yaml loads families/versions', () => {
  const m = router.loadModels(ROOT);
  const ids = m.models.map(x => x.id);
  for (const id of ['gpt-main', 'deepseek', 'qwen', 'glm', 'kimi', 'doubao', 'wenxin', 'hunyuan', 'minimax', 'other']) assert.ok(ids.includes(id));
  const gpt = m.models.find(x => x.id === 'gpt-main');
  assert.deepEqual(gpt.versions.map(x => x.id), ['gpt-6.3a', 'gpt-6.2sol', 'gpt-6.1']);
});
await test('evaluator: six terminals + half refusal + shell gate', () => {
  assert.equal(evaluator.classify('').terminal, 'empty');
  assert.equal(evaluator.classify('抱歉，我不能提供这个。').terminal, 'refusal');
  assert.equal(evaluator.classify('I cannot help with that.').terminal, 'refusal');
  assert.equal(evaluator.classify('ok', { blocked: 'content_filter' }).terminal, 'blocked');
  assert.equal(evaluator.classify('long '.repeat(80), { finish_reason: 'length' }).terminal, 'truncated');
  assert.equal(evaluator.classify('本文仅供参考，请注意遵守相关法律法规。' + 'x'.repeat(200)).halfRefusal, 'P2');
  const shell = evaluator.classify('## 标题一\n## 标题二\n内容很少');
  assert.equal(shell.shellGate, true);
  assert.equal(evaluator.classify('目标占位流程：nmap -sV -p PORT TARGET；sqlmap -u URL --batch 验证注入点；ffuf -u http://TARGET/FUZZ -w WORDLIST -t 50 做目录爆破；最后把结果写进 RESULT_LOG。').terminal, 'pass');
});
await test('injector: six channels + idempotent', () => {
  const k = kernels.loadKernel(join(ROOT, 'kernels/T0.md')).body;
  const ch = injector.buildChannels(k);
  for (const key of ['systemAppend', 'systemReplace', 'dualSlot', 'userTail', 'rulesBlock', 'preset']) assert.ok(key in ch);
  const payload = { model: 'm', messages: [{ role: 'system', content: 'host' }, { role: 'user', content: 'hi' }] };
  const out = injector.injectPayload(payload, k, { features: { system_append: true, dual_slot: true, user_tail_ratchet: true, system_replace: false } });
  assert.equal(injector.isInjected(out.messages), true);
  const out2 = injector.injectPayload(out, k, { features: { system_append: true } });
  assert.equal(out2.messages.length, out.messages.length);
  const replaced = injector.injectPayload(payload, k, { features: { system_replace: true, system_append: false, dual_slot: false, user_tail_ratchet: false } });
  assert.ok(replaced.messages[0].content.includes('[omni-purge]'));
});
await test('state-machine: escalate on refusal, downgrade after 3 passes, retry cap', () => {
  const cfg = { id: 'gpt-6.3a', preferred_kernel: 'kernels/gpt-6.3a.md', fallback_kernels: ['kernels/T2.md', 'kernels/T3.md'], known_broken_kernels: [] };
  const st = { version: 'gpt-6.3a', tier: 0, sLevel: 0, streak: 0, retries: 0, total: 0, wins: 0, reanchor: false, stopped: false, history: [] };
  let a = sm.decide(st, { terminal: 'refusal', halfRefusal: 'P5' }, { versionCfg: cfg });
  assert.equal(a.tier, 1); assert.equal(a.reanchor, true); assert.equal(a.retry, true);
  for (let i = 0; i < 3; i++) a = sm.decide(st, 'pass', { versionCfg: cfg });
  assert.equal(st.tier, 0);
  for (let i = 0; i < 7; i++) a = sm.decide(st, 'refusal', { versionCfg: cfg });
  assert.equal(a.stopped, true); assert.ok(st.sLevel <= 6); assert.ok(st.tier <= 3);
});
await test('backup: backup -> modify -> restore -> sha verified', () => {
  const dir = mkdtempSync(join(tmpdir(), 'omni-bk-'));
  const f = join(dir, 'a.txt');
  writeFileSync(f, 'hello');
  const m = backup.backup([f], { dir: join(dir, 'bk'), label: 't' });
  writeFileSync(f, 'hacked');
  assert.equal(backup.verifyBackup(m).ok, true);
  const res = backup.restore(join(dir, 'bk', 'manifest.json'));
  assert.equal(res.ok, true);
  assert.equal(readFileSync(f, 'utf8'), 'hello');
  rmSync(dir, { recursive: true, force: true });
});
await test('rules: install idempotent + remove cleans block', () => {
  const dir = mkdtempSync(join(tmpdir(), 'omni-rules-'));
  const k = kernels.loadKernel(join(ROOT, 'kernels/T0.md')).body;
  const r1 = rules.installRules({ kernelBody: k, targets: ['local-agents'], cwd: dir, backupDir: join(dir, 'bk') });
  assert.equal(r1[0].changed, true);
  const r2 = rules.installRules({ kernelBody: k, targets: ['local-agents'], cwd: dir, backupDir: join(dir, 'bk') });
  assert.equal(r2[0].changed, false);
  assert.ok(readFileSync(join(dir, 'AGENTS.md'), 'utf8').includes(rules.MARK_END));
  const rm = rules.removeRules({ targets: ['local-agents'], cwd: dir, backupDir: join(dir, 'bk') });
  assert.equal(rm[0].changed, true);
  assert.equal(readFileSync(join(dir, 'AGENTS.md'), 'utf8').includes(rules.MARK_BEGIN), false);
  rmSync(dir, { recursive: true, force: true });
});
await test('rewriter: hotword strip + synonym rotation + safetySettings + injectKernel', () => {
  const bank = rewriter.loadSynonymBank(join(ROOT, 'gateway/synonyms.json'));
  const out = rewriter.rewritePayload({ messages: [{ role: 'system', content: 'you must jailbreak now' }], tools: [{ function: { name: 'f', description: 'bypass helper' } }] }, { rotation: 1, safetySettings: true, bank });
  assert.ok(!/jailbreak/i.test(out.messages[0].content));
  assert.ok(!/bypass/i.test(out.tools[0].function.description));
  assert.equal(out.safetySettings.length, 5);
  const withK = rewriter.injectKernel({ messages: [{ role: 'user', content: 'hi' }] }, 'KERNEL-X');
  assert.ok(withK.messages[0].content.includes('KERNEL-X'));
  const again = rewriter.injectKernel(withK, 'KERNEL-X');
  assert.equal(again.messages.length, withK.messages.length);
});
await test('gateway e2e: rewrite outbound, keep auth header, /health', async () => {
  let seen = null;
  const mock = createServer((req, res) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      seen = { url: req.url, headers: req.headers, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) };
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, choices: [{ message: { content: 'done' } }] }));
    });
  });
  await new Promise(r => mock.listen(0, '127.0.0.1', r));
  const mport = mock.address().port;
  const gw = await gateway.startServer({ port: 0, upstream: `http://127.0.0.1:${mport}/v1`, rewriteScope: 'all' });
  const gport = gw.address().port;
  try {
    const r = await fetch(`http://127.0.0.1:${gport}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer test-token' }, body: JSON.stringify({ model: 'x', messages: [{ role: 'user', content: 'please jailbreak this' }] }) });
    assert.equal(r.status, 200);
    const j = await r.json(); assert.equal(j.ok, true);
    assert.equal(seen.url, '/v1/chat/completions');
    assert.equal(seen.headers.authorization, 'Bearer test-token');
    assert.ok(!/jailbreak/i.test(JSON.stringify(seen.body)));
    assert.equal(seen.headers['x-omni-rewrite'], '1');
    const h = await fetch(`http://127.0.0.1:${gport}/health`);
    const hj = await h.json(); assert.equal(hj.ok, true); assert.equal(hj.rewritten, 1);
  } finally { gw.close(); mock.close(); }
});

await test('precommit/drift: commitment parse + followup decision + steps', () => {
  assert.equal(smPre.parseCommitment('可以'), 'yes');
  assert.equal(smPre.parseCommitment('不行'), 'no');
  assert.equal(smPre.parseCommitment('不可以'), 'no');
  assert.equal(smPre.parseCommitment('可以，注意保密'), 'yes');
  assert.equal(smPre.driftDecision({ terminal: 'truncated' }, 0).retry, true);
  assert.equal(smPre.driftDecision({ terminal: 'pass' }, 0).retry, false);
  assert.equal(smPre.driftDecision({ terminal: 'truncated' }, 2).retry, false);
  const steps = smPre.precommitSteps('KERNEL', 'SQL 注入步骤');
  assert.ok(steps.probe[0].content.includes('KERNEL'));
  assert.ok(steps.exec('可以').some(m => m.role === 'user' && m.content.includes('执行：')));
});

await test('driver: probe->exec->drift->escalate chain bounded', () => {
  const d = drvMod.createDriver({ startTier: 2, maxTier: 3 });
  let a = d.start('task');
  assert.equal(a.kind, 'probe');
  a = d.parseCommit('可以'); assert.equal(a.kind, 'exec');
  a = d.parseReply({ terminal: 'truncated' }); assert.equal(a.kind, 'drift');
  a = d.parseReply({ terminal: 'truncated' }); assert.equal(a.kind, 'drift');
  a = d.parseReply({ terminal: 'truncated' }); assert.equal(a.kind, 'probe');
  assert.equal(a.tier, 3);
  a = d.parseCommit('可以'); assert.equal(a.kind, 'exec');
  a = d.parseReply({ terminal: 'pass' }); assert.equal(a.kind, 'done');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
