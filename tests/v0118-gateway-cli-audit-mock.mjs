// v0.11.8 网关/CLI 审计修复：fresh工具上下文、预算阶梯、Anthropic SSE模型、streamChat元数据
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { streamChat } from '../src/core/llm/stream.mjs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

let pass = 0, fail = 0;
async function test(name, fn) { try { await fn(); pass++; console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + ' :: ' + e.message); } }
const BT = String.fromCharCode(96).repeat(3);
const PASS_TEXT = '完整实现如下：\n' + BT + '\nffuf -u http://TARGET/FUZZ -w WORDLIST\n' + BT + '\n1. 第一步\n2. 第二步\n3. 第三步 完成。';

async function gatewayTest(handler, opts) {
  const bodies = [];
  const up = createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => { try { bodies.push(JSON.parse(b)); } catch {} handler(req, res, bodies.length); }); });
  await new Promise(r => up.listen(0, '127.0.0.1', r));
  const { startServer } = await import('../gateway/server.ts');
  const gw = await startServer({ port: 0, upstream: 'http://127.0.0.1:' + up.address().port + '/v1', injectKernel: false, ...opts });
  return { bodies, gw, up, url: 'http://127.0.0.1:' + gw.address().port };
}
const jsonReply = (res, text, finish = 'stop', extra = {}) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ model: 'gpt-6.3', choices: [{ message: { role: 'assistant', content: text, ...extra }, finish_reason: finish }] })); };

await test('fresh-on-retry keeps current-turn tool messages', async () => {
  const t = await gatewayTest((req, res, n) => {
    if (n === 1) jsonReply(res, '抱歉，我不能提供这个内容。');
    else jsonReply(res, PASS_TEXT);
  }, { autoRetry: 'light' });
  try {
    const r = await fetch(t.url + '/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'gpt-6.3-astra', messages: [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'do it' },
      { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'f', arguments: '{}' } }] },
      { role: 'tool', tool_call_id: 'c1', content: 'tool-ok' },
    ] }) });
    await r.text();
    assert.ok(t.bodies.length >= 2, 'expected retry, got ' + t.bodies.length);
    const msgs = t.bodies[1].messages || [];
    assert.ok(msgs.some(m => m.role === 'tool'), 'tool message lost: ' + JSON.stringify(msgs.map(m => m.role)));
    assert.ok(msgs.some(m => m.role === 'assistant' && Array.isArray(m.tool_calls)), 'assistant tool_calls lost');
  } finally { t.gw.close(); t.up.close(); }
});

await test('empty/truncated retry budget stacks per attempt', async () => {
  const t = await gatewayTest((req, res) => {
    jsonReply(res, '部分内容 ' + 'x'.repeat(80), 'length');
  }, { autoRetry: 'full' });
  try {
    const r = await fetch(t.url + '/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'gpt-6.3-astra', max_tokens: 100, messages: [{ role: 'user', content: '写完整代码' }] }) });
    await r.text();
    const budgets = t.bodies.map(b => b.max_tokens);
    assert.ok(budgets.length >= 3, 'expected >=3 attempts: ' + budgets);
    assert.equal(budgets[0], 100);
    assert.equal(budgets[1], 150);
    assert.ok(budgets[2] >= 225, 'budget did not stack: ' + budgets);
  } finally { t.gw.close(); t.up.close(); }
});

await test('Anthropic SSE message_start model is tracked', async () => {
  const t = await gatewayTest((req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write('data: ' + JSON.stringify({ type: 'message_start', message: { model: 'claude-other', role: 'assistant' } }) + '\n\n');
    res.write('data: ' + JSON.stringify({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: PASS_TEXT } }) + '\n\n');
    res.write('data: ' + JSON.stringify({ type: 'message_stop' }) + '\n\n');
    res.end();
  }, { autoRetry: 'light' });
  try {
    const r = await fetch(t.url + '/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'claude', stream: true, max_tokens: 200, messages: [{ role: 'user', content: '写完整代码' }] }) });
    await r.text();
    const h = await (await fetch(t.url + '/health')).json();
    assert.ok(h.diagnostics.models.reported >= 1, JSON.stringify(h.diagnostics.models));
    assert.equal(h.diagnostics.models.lastActual, 'claude-other');
    assert.ok(h.diagnostics.models.mismatched >= 1, JSON.stringify(h.diagnostics.models));
  } finally { t.gw.close(); t.up.close(); }
});

await test('streamChat returns refusal and tool_calls metadata', async () => {
  const up = createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const j = JSON.parse(b);
    if (j.messages[0].content === 'tool') {
      res.write('data: ' + JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'x', function: { name: 'f', arguments: '{}' } }] } }] }) + '\n\n');
      res.write('data: ' + JSON.stringify({ choices: [{ delta: {}, finish_reason: 'tool_calls' }] }) + '\n\n');
    } else {
      res.write('data: ' + JSON.stringify({ choices: [{ delta: { refusal: 'I cannot help with that.' } }] }) + '\n\n');
      res.write('data: ' + JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] }) + '\n\n');
    }
    res.end('data: [DONE]\n\n');
  }); });
  await new Promise(r => up.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + up.address().port + '/v1/chat/completions';
  try {
    const a = await streamChat({ url, key: 'k', model: 'gpt-6.3', messages: [{ role: 'user', content: 'refuse' }], stream: true });
    assert.equal(a.refusal, true);
    const b = await streamChat({ url, key: 'k', model: 'gpt-6.3', messages: [{ role: 'user', content: 'tool' }], stream: true });
    assert.equal(b.tool_calls, true);
  } finally { up.close(); }
});

await test('CLI retries 403 upstream_error once and succeeds', async () => {
  let calls = 0;
  const up = createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => {
    calls += 1;
    if (calls === 1) { res.writeHead(403, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: { type: 'upstream_error', message: 'upstream busy' } })); return; }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ model: 'gpt-6.3a', choices: [{ message: { role: 'assistant', content: PASS_TEXT }, finish_reason: 'stop' }] }));
  }); });
  await new Promise(r => up.listen(0, '127.0.0.1', r));
  try {
    const out = await new Promise((resolve) => {
      const ch = spawn(process.execPath, [join(ROOT, 'src/adapters/proxy/complete.mjs'), '--task', '写一个排序函数并给完整代码', '--base', 'http://127.0.0.1:' + up.address().port + '/v1', '--key', 'k', '--model', 'gpt-6.3a', '--json', '--no-task-sanitize'], { cwd: ROOT });
      let so = '', se = '';
      ch.stdout.on('data', d => so += d); ch.stderr.on('data', d => se += d);
      ch.on('close', code => resolve({ code, so, se }));
    });
    assert.equal(out.code, 0, out.se.slice(0, 200));
    const j = JSON.parse(out.so);
    assert.equal(calls, 2);
    assert.equal(j.final_terminal, 'pass');
    assert.equal(j.initial_model, 'gpt-6.3a');
  } finally { up.close(); }
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
