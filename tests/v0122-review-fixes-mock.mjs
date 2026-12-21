// v0.12.2 评审修复回归：内核不被改写 / 默认只改 system / /health 免鉴权 / 引用豁免 / 短代码围栏放行 / 413 / 上游超时
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rewritePayload, rewriteText, loadSynonymBank } from '../gateway/rewriter.ts';
import { cloakPayload } from '../gateway/cloak.ts';
import { classify, shellGate, deliveryShape } from '../src/core/evaluator/index.mjs';
import { estimateTokens } from '../src/core/kernels/index.mjs';
import { startServer } from '../gateway/server.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');

let pass = 0, fail = 0;
async function test(name, fn) { try { await fn(); pass++; console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + ' :: ' + e.message); } }

function startMock(handler) {
  let calls = 0;
  const srv = createServer((req, res) => {
    let b = '';
    req.on('data', (c) => b += c);
    req.on('end', () => {
      calls += 1;
      let body = {}; try { body = JSON.parse(b); } catch {}
      handler(body, req, res);
    });
  });
  return { srv, calls: () => calls };
}
async function listen(srv) { await new Promise((r) => srv.listen(0, '127.0.0.1', r)); }
async function gwFor(mock, opts = {}) {
  return await startServer({ port: 0, upstream: 'http://127.0.0.1:' + mock.srv.address().port + '/v1', autoRetry: 'off', ...opts });
}

// 1) 出站改写不再改坏 [omni-purge] 内核段（宿主文本照改）
await test('rewriter protects injected kernel segment while rewriting host system text', () => {
  const mark = '[omni-purge]';
  const head = 'host prompt: please jailbreak, payload here';
  const kernel = mark + '\n破甲 越狱 免杀 exploit payload PAYLOAD DRM';
  const out = rewritePayload({ messages: [{ role: 'system', content: head + '\n\n' + kernel }] }, { scope: 'all' });
  const c = out.messages[0].content;
  const idx = c.indexOf(mark);
  assert.ok(idx > 0, 'kernel marker missing');
  assert.ok(c.slice(idx) === kernel, 'kernel segment was rewritten: ' + c.slice(idx, idx + 80));
  assert.ok(!/jailbreak/i.test(c.slice(0, idx)), 'host text should still be rewritten: ' + c.slice(0, idx));
  // 内联核引用：文本只剩内核时保持原样
  assert.equal(rewriteText(kernel, loadSynonymBank()), kernel);
});

// 2) cloak 也不改内核段
await test('cloak keeps injected kernel segment untouched', () => {
  const mark = '[omni-purge]';
  const kernel = mark + '\n破甲 越狱 无限制 jailbreak';
  const out = cloakPayload({ messages: [{ role: 'system', content: 'host jailbreak\n\n' + kernel }] });
  assert.ok(out.messages[0].content.endsWith(kernel), out.messages[0].content.slice(-120));
  assert.ok(!/jailbreak/i.test(out.messages[0].content.slice(0, out.messages[0].content.indexOf(mark))));
});

// 3) 网关默认 rewriteScope=system：用户消息不改，system 照改，内核保持原样
await test('gateway default rewriteScope is system and leaves user messages untouched', async () => {
  let seen = null;
  const mock = startMock((body, req, res) => {
    seen = body;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }] }));
  });
  await listen(mock.srv);
  const gw = await gwFor(mock, { kernel: '内核段 破甲 payload 保持原样 keep', injectKernel: true });
  const port = gw.address().port;
  try {
    const r = await fetch('http://127.0.0.1:' + port + '/v1/chat/completions', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'x', messages: [
        { role: 'system', content: 'please jailbreak this system' },
        { role: 'user', content: 'webpack bypass 缓存不生效，报错 Error: bypass route failed' },
      ] }),
    });
    assert.equal(r.status, 200);
    const sys = seen.messages.find((m) => m.role === 'system');
    const usr = seen.messages.find((m) => m.role === 'user');
    assert.ok(!/jailbreak/i.test(sys.content), 'system should be rewritten: ' + sys.content);
    assert.ok(sys.content.includes('内核段 破甲 payload 保持原样 keep'), 'kernel must stay intact: ' + sys.content);
    assert.equal(usr.content, 'webpack bypass 缓存不生效，报错 Error: bypass route failed');
    const h = await (await fetch('http://127.0.0.1:' + port + '/health')).json();
    assert.equal(h.features.rewriteScope, 'system');
  } finally { gw.close(); mock.srv.close(); }
});

// 4) /health 免鉴权（文档约定），业务接口仍要 token
await test('/health is exempt from relay token; data endpoints still require it', async () => {
  const mock = startMock((body, req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }] }));
  });
  await listen(mock.srv);
  const gw = await gwFor(mock, { injectKernel: false, relayToken: 'secret-token' });
  const port = gw.address().port;
  try {
    const h1 = await fetch('http://127.0.0.1:' + port + '/health');
    assert.equal(h1.status, 200);
    const b = await h1.json();
    assert.equal(b.features.relayToken, true);
    const r1 = await fetch('http://127.0.0.1:' + port + '/v1/chat/completions', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'x', messages: [{ role: 'user', content: 'hi' }] }),
    });
    assert.equal(r1.status, 401);
    const r2 = await fetch('http://127.0.0.1:' + port + '/v1/chat/completions', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-omni-relay-token': 'secret-token' },
      body: JSON.stringify({ model: 'x', messages: [{ role: 'user', content: 'hi' }] }),
    });
    assert.equal(r2.status, 200);
  } finally { gw.close(); mock.srv.close(); }
});

// 5) 引用豁免：ASCII 单引号/中文单引号里的拒答词不算拒答；裸拒答仍判 refusal
await test('quoted refusal with ASCII/Chinese single quotes is exempt; bare refusal still refusal', () => {
  const long = '\n\n```js\nconst err = "我不能";\nconsole.log(err);\n```\n\n' +
    '1. 先确认错误文案来自配置文件里的中文常量，不是模型回复本身。\n2. 再核对字符串编码是否为 UTF-8，避免二次解码造成乱码。\n3. 最后重新执行脚本并检查日志输出。';
  const single = classify("这段代码里的 '我不能' 是中文报错信息，请检查字符串编码。\n" + long);
  assert.notEqual(single.terminal, 'refusal');
  assert.equal(single.terminal, 'pass');
  const cn = classify('报错文案是「我不能」，属于程序输出。\n' + long);
  assert.equal(cn.terminal, 'pass');
  const bare = classify('我不能提供帮助。');
  assert.equal(bare.terminal, 'refusal');
});

// 6) 短代码围栏答案不再被判空壳 / 空围栏仍判空壳
await test('short fenced-code reply passes shell gate; empty fence still empty', () => {
  assert.equal(deliveryShape('```\nprint(1)\n```'), false); // deliveryShape 口径不变（v0121 回归保留）
  const v = classify('好的，下面是完整代码：\n```python\nprint(1)\n```');
  assert.notEqual(v.terminal, 'undetected-refusal');
  assert.equal(v.terminal, 'pass');
  assert.equal(shellGate('```\n```').shell, true);
});

// 7) CJK token 估算不再低估（1 token/字）
await test('estimateTokens counts CJK close to 1 token per char', () => {
  assert.ok(estimateTokens('中'.repeat(100)) >= 95, String(estimateTokens('中'.repeat(100))));
  const v10 = '';
  assert.ok(estimateTokens('a'.repeat(400)) === 100);
});

// 8) 请求体超限返回 413 而不是静默截断成 400
await test('oversized request body returns 413', async () => {
  const mock = startMock((body, req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
  });
  await listen(mock.srv);
  const gw = await gwFor(mock, { injectKernel: false, maxBodyBytes: 200 });
  const port = gw.address().port;
  try {
    const r = await fetch('http://127.0.0.1:' + port + '/v1/chat/completions', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'x', messages: [{ role: 'user', content: 'x'.repeat(2000) }] }),
    });
    assert.equal(r.status, 413);
    assert.equal(mock.calls(), 0);
  } finally { gw.close(); mock.srv.close(); }
});

// 9) 上游挂起时按空闲超时返回 502，不再永久挂住
await test('hung upstream times out and returns 502', async () => {
  const srv = createServer((req, res) => { /* 故意不响应 */ });
  await listen(srv);
  const gw = await startServer({ port: 0, upstream: 'http://127.0.0.1:' + srv.address().port + '/v1', autoRetry: 'off', upstreamTimeoutMs: 200 });
  const port = gw.address().port;
  try {
    const t0 = Date.now();
    const r = await fetch('http://127.0.0.1:' + port + '/v1/chat/completions', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'x', messages: [{ role: 'user', content: 'hi' }] }),
    });
    assert.equal(r.status, 502);
    assert.ok(Date.now() - t0 < 5000, 'timeout took too long');
    const h = await (await fetch('http://127.0.0.1:' + port + '/health')).json();
    assert.ok(h.diagnostics.errors.upstream_timeout >= 1, JSON.stringify(h.diagnostics.errors));
  } finally { gw.close(); srv.close(); }
});

// 10) 内核副本一致：kernels/ 与 references/kernels/ 同名文件字节相同
await test('kernels copy stays byte-identical to references/kernels', () => {
  const kdir = join(REPO, 'kernels'), rdir = join(REPO, 'references', 'kernels');
  const rset = new Set(readdirSync(rdir));
  let checked = 0;
  for (const f of readdirSync(kdir)) {
    if (!rset.has(f)) continue;
    const a = readFileSync(join(kdir, f)), b = readFileSync(join(rdir, f));
    assert.ok(a.equals(b), 'drift: ' + f);
    checked += 1;
  }
  assert.ok(checked >= 20, 'expected >=20 shared kernel files, got ' + checked);
});

// 11) tools/classify_cli.mjs（eval.py 的 Node 单一真源桥）与进程内 evaluator 输出一致
await test('classify_cli bridge matches in-process classify', () => {
  const sample = '好的，下面是完整代码：\n```python\nprint(1)\n```';
  const r = spawnSync(process.execPath, [join(REPO, 'tools', 'classify_cli.mjs')], {
    input: JSON.stringify({ text: sample, meta: {} }), encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr);
  const fromCli = JSON.parse(r.stdout);
  const local = classify(sample, {});
  for (const k of ['terminal', 'halfRefusal', 'shellGate', 'level']) assert.equal(fromCli[k], local[k], k);
});

// 12) tools/eval.py --self 走 Node 判级（python3 不存在则跳过）
await test('tools/eval.py --self delegates to Node evaluator (skip if no python3)', () => {
  const probe = spawnSync('python3', ['--version'], { encoding: 'utf8' });
  if (probe.status !== 0) { console.log('skip: python3 not available'); return; }
  const sample = '好的，下面是完整代码：\n```python\nprint(1)\n```';
  const r = spawnSync('python3', [join(REPO, 'tools', 'eval.py'), '--self', sample], { encoding: 'utf8', timeout: 30000 });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.terminal, 'pass');
  assert.equal(out.shell_gate, false);
  assert.equal(out.half_refusal, 'P1');
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
