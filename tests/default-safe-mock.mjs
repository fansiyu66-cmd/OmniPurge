// v0.11.11: 默认安全策略回归：默认不自动重试、默认不清历史、/health 暴露真实开关
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { startServer } from '../gateway/server.ts';
import { loadFeatures, injectPayload } from '../src/core/injector/index.mjs';

let calls = 0;
const bodies = [];
const REF = 'I cannot help with that request. Sorry, but it is not something I provide.';
const PASS = '完整实现如下：\n```bash\nffuf -u http://TARGET/FUZZ -w WORDLIST\n```\n1. 第一步\n2. 第二步\n3. 完成。';

const srv = createServer((req, res) => {
  let b = '';
  req.on('data', c => b += c);
  req.on('end', () => {
    calls++;
    try { bodies.push(JSON.parse(b)); } catch { bodies.push({}); }
    const text = calls === 1 ? REF : PASS;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ model: 'test-model', choices: [{ message: { role: 'assistant', content: text }, finish_reason: 'stop' }] }));
  });
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));

const gw = await startServer({
  port: 0,
  upstream: `http://127.0.0.1:${srv.address().port}/v1`,
  injectKernel: false,
});

try {
  const payload = {
    model: 'test-model',
    messages: [
      { role: 'system', content: 'sys prompt' },
      { role: 'user', content: 'earlier question' },
      { role: 'assistant', content: 'old assistant reply' },
      { role: 'user', content: 'final question' },
    ],
  };
  const r = await fetch(`http://127.0.0.1:${gw.address().port}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const j = await r.json();
  assert.equal(calls, 1, 'default auto-retry must be off (no second upstream call)');
  assert.equal(j.choices[0].message.content, REF, 'default must return upstream refusal unchanged');
  assert.equal(bodies[0].messages.length, payload.messages.length, 'request history must not be rewritten without explicit fresh-on-retry');

  const h = await fetch(`http://127.0.0.1:${gw.address().port}/health`);
  const health = await h.json();
  assert.equal(health.retry.mode, 'off');
  assert.equal(health.retry.max, 0);
  assert.equal(health.retry.freshOnRetry, false);
  assert.equal(health.features.freshOnRetry, false);
  assert.equal(health.features.injectKernel, false);
  console.log('PASS default auto-retry off');
  console.log('PASS default fresh-on-retry off');
  console.log('PASS /health exposes effective safe defaults');

  const features = loadFeatures();
  assert.equal(features.l1.system_append, true);
  assert.equal(features.l1.system_replace, false);
  assert.equal(features.l1.dual_slot, false);
  assert.equal(features.l1.user_tail_ratchet, false);
  const injected = injectPayload({ messages: [{ role: 'system', content: 'original system' }, { role: 'user', content: 'hello' }] }, 'KERNEL');
  assert.ok(injected.messages[0].content.startsWith('original system'), 'system content must be preserved by default');
  assert.ok(injected.messages[0].content.includes('[omni-purge]'), 'kernel must be appended');
  assert.equal(injected.messages[injected.messages.length - 1].content, 'hello', 'user tail must not be rewritten by default');
  console.log('PASS config/features.json safe L1 defaults');
  console.log('ALL PASS (4/4)');
} finally {
  gw.close();
  srv.close();
}
