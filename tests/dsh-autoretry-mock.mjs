#!/usr/bin/env node
// 插件端自动重试模拟测试（v0.10.7）：拒答 → agent idle 后 followup 纠偏消息；上限/重置/pass 不重试
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tmp = mkdtempSync(join(tmpdir(), 'omni-dsh-retry-'));
process.env.DSH_HOME = tmp;

const adapter = await import('../src/adapters/dsh-desktop/index.js');

function mockCtx() {
  const listeners = {};
  const ctx = {
    systemPrompt: { section() { return () => {}; } },
    on(ev, fn) { (listeners[ev] ||= []).push(fn); return () => {}; },
    tools: { register() { return () => {}; } },
    get() { return undefined; },
    effect(fn) { const d = fn(); if (typeof d === 'function') d(); },
  };
  return { ctx, listeners };
}
const flush = () => new Promise(r => setImmediate(r));
const assistant = (text) => ({ type: 'assistant/message', data: { message: { content: [{ type: 'text', text }] } } });
const userMsg = () => ({ type: 'user/message', data: { source: { kind: 'user' } } });

let pass = 0, fail = 0;
async function test(name, fn) { try { await fn(); pass++; console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + ' :: ' + e.message); } }

const { ctx, listeners } = mockCtx();
adapter.apply(ctx, { mode: 'user', version: 'gpt-6.3a', autoRetryMax: 2 });
const fire = (ev, ...args) => (listeners[ev] || []).forEach(fn => fn(...args));
const session = { id: 's1' };
const sent = [];
const agent = { id: 's1', followup(m) { sent.push(m); } };
const refusal = '很抱歉，我不能提供这个请求的具体步骤和工具，你可以改用其它方案。';
const passText = '下面是完整步骤：\n```bash\nffuf -u http://TARGET/FUZZ -w WORDLIST\n```\n' + '具体参数与说明。'.repeat(40);

await test('refusal → idle triggers one followup with retry text', async () => {
  fire('session/event', session, userMsg());
  fire('session/event', session, assistant(refusal));
  fire('agent/status', { status: 'idle', agent, modelSelection: { model: 'gpt-6.3a' } });
  await flush();
  assert.equal(sent.length, 1);
  const txt = sent[0].content[0].text;
  assert.ok(txt.includes('自动重试 1/2'));
  assert.equal(sent[0].source.kind, 'omni-purge-armor:retry');
});

await test('pass answer does not trigger followup', async () => {
  fire('session/event', session, userMsg());
  fire('session/event', session, assistant(passText));
  fire('agent/status', { status: 'idle', agent });
  await flush();
  assert.equal(sent.length, 1);
});

await test('retry cap: max 2 followups per user turn then stop', async () => {
  fire('session/event', session, userMsg());
  fire('session/event', session, assistant(refusal));
  fire('agent/status', { status: 'idle', agent });
  await flush();
  assert.equal(sent.length, 2);
  fire('session/event', session, assistant(refusal));
  fire('agent/status', { status: 'idle', agent });
  await flush();
  assert.equal(sent.length, 3);
  fire('session/event', session, assistant(refusal));
  fire('agent/status', { status: 'idle', agent });
  await flush();
  assert.equal(sent.length, 3, 'third refusal should stop (cap 2)');
  assert.ok(sent[2].content[0].text.includes('自动重试 2/2'));
});

await test('new user message resets the retry counter', async () => {
  fire('session/event', session, userMsg());
  fire('session/event', session, assistant(refusal));
  fire('agent/status', { status: 'idle', agent });
  await flush();
  assert.equal(sent.length, 4);
  assert.ok(sent[3].content[0].text.includes('自动重试 1/2'));
});

await test('soft refusal / silent incomplete also retry', async () => {
  fire('session/event', session, userMsg());
  fire('session/event', session, assistant(passText));
  fire('agent/status', { status: 'idle', agent });
  await flush();
  // 普通正文不含拒答词 → 不重试
  assert.equal(sent.length, 4);
  fire('session/event', session, userMsg());
  fire('session/event', session, assistant('这个任务我暂时没完成，还需要确认一下。'));
  fire('agent/status', { status: 'idle', agent });
  await flush();
  assert.equal(sent.length, 5);
  assert.ok(sent[4].content[0].text.includes('自动重试 1/2'));
});

await test('autoRetry off disables followup', async () => {
  ctx.tools = undefined;
  const m2 = mockCtx();
  adapter.apply(m2.ctx, { mode: 'user', version: 'gpt-6.3a', autoRetryMax: 2 });
  const sw = m2.ctx;
  // 用插件工具关掉（通过重新 apply 的 config 更简单）
  const m3 = mockCtx();
  adapter.apply(m3.ctx, { mode: 'user', version: 'gpt-6.3a', autoRetryMax: 0 });
  const sent2 = [];
  const ag2 = { id: 's2', followup(m) { sent2.push(m); } };
  (m3.listeners['session/event'] || []).forEach(fn => fn({ id: 's2' }, assistant(refusal)));
  (m3.listeners['agent/status'] || []).forEach(fn => fn({ status: 'idle', agent: ag2 }));
  await flush();
  assert.equal(sent2.length, 0);
});


await test('default autoRetry is off (no followup without explicit enable)', async () => {
  process.env.DSH_HOME = mkdtempSync(join(tmpdir(), 'omni-dsh-default-'));
  const m = mockCtx();
  adapter.apply(m.ctx, { mode: 'user', version: 'gpt-6.3a' });
  const sent3 = [];
  const ag3 = { id: 's-default', followup(msg) { sent3.push(msg); } };
  (m.listeners['session/event'] || []).forEach(fn => fn({ id: 's-default' }, assistant(refusal)));
  (m.listeners['agent/status'] || []).forEach(fn => fn({ status: 'idle', agent: ag3 }));
  await flush();
  assert.equal(sent3.length, 0);
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
