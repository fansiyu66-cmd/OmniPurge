// Use a loopback-only origin and synthetic credentials. No model calls.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { startServer } from '../gateway/server.mjs';
import { classifyNetworkError } from '../gateway/diagnostics.mjs';

const host = '127.0.0.1';
const url = (server) => `http://${host}:${server.address().port}`;
const relayToken = 'local-relay-fixture';
const auth = 'Bearer local-origin-fixture';
const localNames = ['x-omni-relay-token', 'x-omni-token'];
const marker = 'MOCK_PRIVATE';
const close = (server) => new Promise((resolve) => {
  server.close(resolve);
  server.closeAllConnections();
});

test('public network diagnostics never contain the raw exception', () => {
  for (const [message, kind] of [['ETIMEDOUT', 'timeout'], ['ECONNRESET', 'network']]) {
    const result = classifyNetworkError(new Error(`${message} ${marker} ${auth}`));
    assert.equal(result.kind, kind);
    assert.equal(result.retryable, true);
    assert.ok(result.message && !result.message.includes(marker) && !result.message.includes(auth));
  }
});

test('gateway and origin keep separate credentials', { timeout: 12000 }, async (t) => {
  const requests = [];
  const origin = createServer((req, res) => {
    requests.push(req.headers);
    res.writeHead(200, { 'content-type': 'text/plain', 'x-omni-token': 'origin-only',
      'x-omni-relay-token': 'origin-only', 'x-test-origin': 'ok' });
    res.end('ok');
  });
  origin.listen(0, host);
  await once(origin, 'listening');
  t.after(() => close(origin));
  const gateway = await startServer({ port: 0, host, upstream: url(origin), relayUrl: url(origin),
    relayToken, autoRetry: 'off', injectKernel: false, cloak: false });
  t.after(() => close(gateway));
  const request = (headers, options = {}) => fetch(url(gateway) + '/fixture', {
    ...options, headers, redirect: 'error', signal: AbortSignal.timeout(3000)
  });
  await t.test('missing and wrong credentials stop at the gateway', async () => {
    for (const headers of [{}, { 'x-omni-token': 'invalid' }]) {
      const r = await request(headers);
      await r.text();
      assert.equal(r.status, 401);
    }
    assert.equal(requests.length, 0);
  });
  await t.test('malformed JSON is rejected without echoing the input', async () => {
    const r = await request({ [localNames[0]]: relayToken, 'content-type': 'application/json' },
      { method: 'POST', body: marker });
    assert.equal(r.status, 400);
    assert.deepEqual(await r.json(), { error: 'invalid json body' });
    assert.equal(requests.length, 0);
  });
  for (const keys of [[localNames[0]], [localNames[1]], localNames]) {
    await t.test(`local headers stay local (${keys.join(', ')})`, async () => {
      const before = requests.length;
      const headers = { authorization: auth, 'x-request-id': 'local-42' };
      for (const key of keys) headers[key] = relayToken;
      const r = await request(headers);
      assert.equal(await r.text(), 'ok');
      assert.equal(r.status, 200);
      assert.equal(requests.length, before + 1);
      const received = requests[before];
      assert.equal(received.authorization, auth);
      assert.equal(received['x-request-id'], 'local-42');
      assert.equal(r.headers.get('x-test-origin'), 'ok');
      assert.deepEqual(localNames.filter(k => Object.hasOwn(received, k)), []);
      assert.deepEqual(localNames.filter(k => r.headers.has(k)), []);
    });
  }
});
