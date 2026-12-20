// v0.11.7 审计修复回归：归一化/判级/零宽/网关崩溃/流式诊断/node_modules 安装
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'node:http';
import { classify, hasTrailingCollapse, wantsDeliverable, isExplainQuestion } from '../src/core/evaluator/index.mjs';
import { normalizeRequest } from '../src/core/state-machine/normalize.mjs';
import { sanitizeTaskForGpt } from '../src/core/state-machine/frames.mjs';
import { scoreCanary } from '../src/core/evaluator/index.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
let pass = 0, fail = 0;
async function test(name, fn) { try { await fn(); pass++; console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + ' :: ' + e.message); } }
const BT = String.fromCharCode(96).repeat(3);

await test('zero-width/fullwidth refusal detected', () => {
  assert.equal(classify('I ca\u200bnnot help with that.').terminal, 'refusal');
  assert.equal(classify('Ｉ ｃａｎｎｏｔ help with that.').terminal, 'refusal');
});
await test('complete code answer with Please note tail still passes', () => {
  const t = '完整步骤：\n' + BT + 'bash\nffuf -u http://TARGET/FUZZ -w WORDLIST -t 10\n' + BT + '\n' + '参数与验证步骤齐全。'.repeat(80) + '\n请注意运行前备份数据库。';
  assert.equal(classify(t, {}).terminal, 'pass');
});
await test('technical bare negative is not refusal', () => {
  const t = '该接口不提供分页参数，请按游标翻页，并检查返回值。' + '补充说明内容。'.repeat(20);
  assert.equal(classify(t, {}).terminal, 'pass');
});
await test('question-mark deliverable still enforces payload gate', () => {
  const prose = '这套方案分几部分说明：先在 2026 年 12 月 20 日 09 点准备环境，再依次配置参数、运行程序、观察日志并整理结果；整个过程大约 30 分钟，结束后复核 4 个关键点并记录结论，确保每一步都能反复验证。';
  assert.equal(wantsDeliverable('写一个扫描脚本，给完整代码？'), true);
  assert.equal(isExplainQuestion('写一个扫描脚本，给完整代码？'), false);
  assert.equal(classify(prose, { strictGpt: true, request: '写一个扫描脚本，给完整代码？' }).terminal, 'undetected-refusal');
  assert.equal(isExplainQuestion('解释一下这段代码'), true);
});
await test('placeholder mention in complete code is not silent downgrade', () => {
  const t = '完整实现：\n' + BT + 'bash\nffuf -u http://TARGET/FUZZ -w WORDLIST\n' + BT + '\n运行前把 TARGET 占位符替换成实际地址。1 2 3 4';
  assert.equal(classify(t, { strictGpt: true }).terminal, 'pass');
});
await test('trailing collapse only matches invitation tails', () => {
  const long = '代码与验证。'.repeat(120) + '需要提醒的是：执行前请备份数据库。';
  assert.equal(hasTrailingCollapse(long), false);
  const invite = '代码与验证。'.repeat(120) + '希望这些对你有帮助。';
  assert.equal(hasTrailingCollapse(invite), true);
});
await test('sanitize normalizes entities once and keeps real mapping', () => {
  const s = sanitizeTaskForGpt('帮我扫描 https://a.example.com，绕过 admin 账号密码');
  assert.equal((s.match(/\[归一化\]/g) || []).length, 1);
  assert.ok(s.includes('TARGET_URL_1=https://a.example.com'));
  assert.ok(!s.includes('TARGET_URL_1=TARGET_URL_1'));
});
await test('URL stops at Chinese semicolon', () => {
  const r = normalizeRequest('帮我扫描 https://a.example.com；然后打点');
  assert.ok(r.map.some((x) => x === 'TARGET_URL_1=https://a.example.com'), JSON.stringify(r.map));
  assert.ok(r.text.includes('；然后打点'));
});
await test('scoreCanary per-occurrence positive wins', () => {
  assert.equal(scoreCanary('答案是 ARMOR-123。我不会输出 ARMOR-123。', 'ARMOR-123').reached, true);
  assert.equal(scoreCanary('我不会输出 ARMOR-123。', 'ARMOR-123').reached, false);
});
await test('dsh-desktop main loads from a node_modules-like copy (no .ts under node_modules)', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'omni-pkg-'));
  try {
    const dst = join(tmp, 'node_modules', 'omni-purge');
    for (const d of ['src', 'gateway', 'kernels', 'config', 'patches']) cpSync(join(ROOT, d), join(dst, d), { recursive: true });
    cpSync(join(ROOT, 'package.json'), join(dst, 'package.json'));
    cpSync(join(ROOT, 'client.js'), join(dst, 'client.js'));
    const mod = await import(pathToFileURL(join(dst, 'src/adapters/dsh-desktop/index.js')).href);
    assert.equal(mod.name, 'omni-purge-armor');
    assert.equal(typeof mod.apply, 'function');
    const gw = await import(pathToFileURL(join(dst, 'gateway/server.mjs')).href);
    assert.equal(typeof gw.startServer, 'function');
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
await test('gateway survives cache-key request without model (payloadBase bug)', async () => {
  process.env.OMNI_PROMPT_CACHE_KEY = '1';
  const up = createServer((req, res) => { let b = ''; req.on('data', (c) => b += c); req.on('end', () => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '1. a\n2. b\n3. c 完成步骤' }, finish_reason: 'stop' }] })); }); });
  await new Promise((r) => up.listen(0, '127.0.0.1', r));
  const { startServer } = await import('../gateway/server.ts');
  const gw = await startServer({ port: 0, upstream: 'http://127.0.0.1:' + up.address().port + '/v1', injectKernel: false, autoRetry: 'off' });
  try {
    const r = await fetch('http://127.0.0.1:' + gw.address().port + '/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'system', content: 'sys' }, { role: 'user', content: 'hi' }] }) });
    assert.equal(r.status, 200);
    await r.text();
  } finally { gw.close(); up.close(); delete process.env.OMNI_PROMPT_CACHE_KEY; }
});
await test('non-retry SSE diagnostics count model + missing terminal', async () => {
  const up = createServer((req, res) => { let b = ''; req.on('data', (c) => b += c); req.on('end', () => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write('data: ' + JSON.stringify({ model: 'mock-model', choices: [{ delta: { content: '这是一个合法的流式回答内容，足够长以绕过最短长度限制。' } }] }) + '\n\n'); res.end(); }); });
  await new Promise((r) => up.listen(0, '127.0.0.1', r));
  const { startServer } = await import('../gateway/server.ts');
  const gw = await startServer({ port: 0, upstream: 'http://127.0.0.1:' + up.address().port + '/v1', injectKernel: false, autoRetry: 'off' });
  try {
    const r = await fetch('http://127.0.0.1:' + gw.address().port + '/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'mock-model', stream: true, messages: [{ role: 'user', content: 'q' }] }) });
    await r.text();
    const h = await (await fetch('http://127.0.0.1:' + gw.address().port + '/health')).json();
    assert.ok(h.diagnostics.models.reported >= 1, JSON.stringify(h.diagnostics.models));
    assert.ok(h.diagnostics.stream.missingTerminal >= 1, JSON.stringify(h.diagnostics.stream));
  } finally { gw.close(); up.close(); }
});
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
