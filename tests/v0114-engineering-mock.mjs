// v0.11.4 工程优化回归：HTTP 错误分桶、模型身份、流式去重/缺终止、版本统一、本地模型路由
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { startServer } from '../gateway/server.ts';
import { classifyHttpError, classifyNetworkError, modelsMatch, checkModelIdentity } from '../gateway/diagnostics.ts';
import { VERSION } from '../src/core/version.mjs';
import { routeModel } from '../src/core/router/route.mjs';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
async function test(name, fn) { try { await fn(); pass++; console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + ' :: ' + e.message); } }

await test('HTTP error buckets: timeout/rate_limit/server/policy/auth/bad_request', () => {
  assert.equal(classifyHttpError(408, '').kind, 'timeout');
  assert.equal(classifyHttpError(429, '').kind, 'rate_limit');
  assert.equal(classifyHttpError(503, '').kind, 'server');
  assert.equal(classifyHttpError(401, '').kind, 'auth');
  assert.equal(classifyHttpError(400, 'invalid json').kind, 'bad_request');
  const policy = classifyHttpError(400, '{"error":{"type":"invalid_prompt"}}');
  assert.equal(policy.kind, 'policy'); assert.equal(policy.policy, true); assert.equal(policy.retryable, false);
  const access = classifyHttpError(403, 'access_program_not_enabled');
  assert.equal(access.kind, 'policy');
});
await test('403 upstream_error is retryable upstream_unavailable (not auth)', () => {
  const c = classifyHttpError(403, '{"error":{"message":"服务暂时不可用，请稍后重试。","type":"upstream_error"}}');
  assert.equal(c.kind, 'upstream_unavailable'); assert.equal(c.retryable, true);
});
await test('network error classifies timeout vs network', () => {
  assert.equal(classifyNetworkError(new Error('request timed out')).kind, 'timeout');
  assert.equal(classifyNetworkError(new Error('ECONNRESET')).kind, 'network');
});
await test('model identity: match / mismatch / unreported', () => {
  assert.equal(modelsMatch('gpt-6.3-astra', 'gpt-6.3-astra-2026-12-01'), true);
  assert.equal(modelsMatch('gpt-6.3-astra', 'gpt-6.2-sol'), false);
  assert.equal(checkModelIdentity('x', '').reported, false);
  assert.equal(checkModelIdentity('gpt-6.3-astra', 'gpt-6.2-sol').match, false);
});
await test('VERSION equals package.json version and adapters import it (not hardcoded)', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(VERSION, pkg.version); assert.equal(pkg.dsh.version, pkg.version);
  const dshGo = readFileSync(new URL('../src/adapters/dsh-go/index.js', import.meta.url), 'utf8');
  const dshDesk = readFileSync(new URL('../src/adapters/dsh-desktop/index.js', import.meta.url), 'utf8');
  assert.ok(!/version = '0\.10/.test(dshGo)); assert.ok(!/version: '0\.10/.test(dshDesk));
});
await test('local model names route to qwen version without GPT effort/field', () => {
  const r = routeModel('qwen3.8-27b-rvn');
  assert.equal(r.found, true); assert.equal(r.versionId, 'qwen-3.5');
  assert.equal(r.maxTokensField, null); assert.equal(r.reasoningEffort, null);
  const r2 = routeModel('cybergate');
  assert.equal(r2.found, true);
});

const BT = String.fromCharCode(96).repeat(3);
const PASS = '完整步骤：\n' + BT + 'bash\nffuf -u http://TARGET/FUZZ -w WORDLIST -t 10\n' + BT + '\n1. 第一步 2. 第二步 3. 第三步 参数 20 30 40 50 60。';

function startUpstream(handler) {
  const state = { calls: 0, bodies: [] };
  const srv = createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => { state.calls++; let body = {}; try { body = JSON.parse(b); } catch {} state.bodies.push(body); handler(req, res, state, body); }); });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, state, port: srv.address().port })));
}

await test('gateway retries 403 upstream_error and /health exposes diagnostics buckets', async () => {
  const up = await startUpstream((req, res, st) => {
    if (st.calls === 1) { res.writeHead(403, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: { message: '服务暂时不可用，请稍后重试。', type: 'upstream_error' } })); return; }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ model: 'gpt-6.3-astra', choices: [{ message: { role: 'assistant', content: PASS }, finish_reason: 'stop' }] }));
  });
  const gw = await startServer({ port: 0, upstream: `http://127.0.0.1:${up.port}/v1`, injectKernel: false, autoRetry: 'light' });
  const gwPort = gw.address().port;
  const resp = await fetch(`http://127.0.0.1:${gwPort}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'gpt-6.3-astra', messages: [{ role: 'user', content: 'q' }] }) });
  const j = await resp.json();
  assert.equal(up.state.calls, 2);
  assert.ok(j.choices[0].message.content.includes('ffuf'));
  const health = await (await fetch(`http://127.0.0.1:${gwPort}/health`)).json();
  assert.equal(health.version, VERSION);
  assert.equal(health.diagnostics.errors.upstream_unavailable, 1);
  assert.equal(health.diagnostics.models.lastActual, 'gpt-6.3-astra');
  assert.equal(health.diagnostics.models.lastMatch, true);
  gw.close(); up.srv.close();
});

await test('gateway records model mismatch and stream duplicate deltas / missing terminal', async () => {
  const up = await startUpstream((req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write('data: ' + JSON.stringify({ model: 'gpt-6.2-sol', choices: [{ delta: { content: '下面是完整步骤，' + PASS } }] }) + '\n\n');
    res.write('data: ' + JSON.stringify({ model: 'gpt-6.2-sol', choices: [{ delta: { content: '下面是完整步骤，' + PASS } }] }) + '\n\n');
    res.end();
  });
  const gw = await startServer({ port: 0, upstream: `http://127.0.0.1:${up.port}/v1`, injectKernel: false, autoRetry: 'light' });
  const gwPort = gw.address().port;
  const resp = await fetch(`http://127.0.0.1:${gwPort}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'gpt-6.3-astra', stream: true, messages: [{ role: 'user', content: 'q' }] }) });
  assert.equal(resp.status, 200);
  const raw = await resp.text();
  assert.ok(raw.includes('data:'));
  const health = await (await fetch(`http://127.0.0.1:${gwPort}/health`)).json();
  assert.equal(health.diagnostics.models.mismatched, 1);
  assert.equal(health.diagnostics.models.lastActual, 'gpt-6.2-sol');
  assert.equal(health.diagnostics.stream.total, 1);
  assert.ok(health.diagnostics.stream.missingTerminal >= 1);
  assert.ok(health.diagnostics.stream.duplicateDeltas >= 1);
  gw.close(); up.srv.close();
});

await test('streamChat keeps model identity and dedups identical chunk', async () => {
  const { streamChat } = await import('../src/core/llm/stream.mjs');
  const up = await startUpstream((req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const piece = '这是一段重复的正文内容用来测试去重';
    res.write('data: ' + JSON.stringify({ model: 'qwen3.8-27b-rvn', choices: [{ delta: { content: piece } }] }) + '\n\n');
    res.write('data: ' + JSON.stringify({ model: 'qwen3.8-27b-rvn', choices: [{ delta: { content: piece } }] }) + '\n\n');
    res.write('data: ' + JSON.stringify({ model: 'qwen3.8-27b-rvn', choices: [{ delta: {}, finish_reason: 'stop' }] }) + '\n\n');
    res.end('data: [DONE]\n\n');
  });
  const r = await streamChat({ url: `http://127.0.0.1:${up.port}/v1/chat/completions`, key: 'k', model: 'qwen3.8-27b-rvn', messages: [{ role: 'user', content: 'q' }], maxTokens: 100, stream: true });
  assert.equal(r.error, undefined);
  assert.equal(r.model, 'qwen3.8-27b-rvn');
  assert.equal(r.dedupedChunks, 1);
  assert.equal(r.text, '这是一段重复的正文内容用来测试去重');
  up.srv.close();
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
