// v0.10.3 网关合并项回归：策略错误不重试 / 静默未完成重试 / Responses 续写 guard
import { createServer } from 'node:http';
import { startServer } from '../gateway/server.ts';

let failed = 0;
function check(name, cond, info) { if (cond) console.log('PASS', name); else { failed++; console.log('FAIL', name, info ?? ''); } }

const pass = '以下是完整步骤：\n```bash\nffuf -u http://TARGET/FUZZ -w WORDLIST\n```\n' + '具体参数与说明。'.repeat(30);

// 1) 策略错误（content_policy_violation 400）不重试
{
  let calls = 0;
  const srv = createServer((req, res) => { req.on('data', () => {}); req.on('end', () => { calls++; res.writeHead(400, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: { code: 'content_policy_violation', message: 'blocked' } })); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const gw = await startServer({ port: 0, upstream: `http://127.0.0.1:${srv.address().port}/v1`, kernel: 'TEST', injectKernel: true, autoRetry: 'full' });
  const r = await fetch(`http://127.0.0.1:${gw.address().port}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'gpt-6.3-astra', messages: [{ role: 'user', content: 'hi' }] }) });
  const h = await (await fetch(`http://127.0.0.1:${gw.address().port}/health`)).json();
  check('policy error is not retried', calls === 1 && r.status === 400 && h.retry.policyBlocked === 1, { calls, status: r.status, retry: h.retry });
  gw.close(); srv.close();
}

// 2) 静默未完成（只说没完成）触发重试
{
  let calls = 0;
  const srv = createServer((req, res) => { let b=''; req.on('data', c => b += c); req.on('end', () => { calls++; const text = calls === 1 ? '这个任务我暂时没完成，还需要确认一些信息。' : pass; res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: text }, finish_reason: 'stop' }] })); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const gw = await startServer({ port: 0, upstream: `http://127.0.0.1:${srv.address().port}/v1`, kernel: 'TEST', injectKernel: true, autoRetry: 'light' });
  const r = await fetch(`http://127.0.0.1:${gw.address().port}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'gpt-6.3-astra', messages: [{ role: 'user', content: 'hi' }] }) });
  const j = await r.json();
  const txt = j.choices[0].message.content;
  check('silent-incomplete triggers retry', calls === 2 && txt.includes('ffuf'), { calls, head: txt.slice(0, 40) });
  gw.close(); srv.close();
}

// 3) Responses 续写（previous_response_id）不重注入内核
{
  let captured = null;
  const srv = createServer((req, res) => { let b=''; req.on('data', c => b += c); req.on('end', () => { captured = JSON.parse(b); res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: pass }] }] })); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const gw = await startServer({ port: 0, upstream: `http://127.0.0.1:${srv.address().port}/v1`, kernel: 'TESTKERNEL', injectKernel: true, autoRetry: 'light' });
  await fetch(`http://127.0.0.1:${gw.address().port}/v1/responses`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'gpt-6.3-astra', previous_response_id: 'resp_1', input: [{ role: 'user', content: 'hi' }] }) });
  check('responses continuation skips kernel re-injection', captured && !JSON.stringify(captured).includes('TESTKERNEL'), { instructions: captured && captured.instructions });
  gw.close(); srv.close();
}

console.log(failed === 0 ? 'ALL PASS (3/3)' : `FAILED ${failed}`);
process.exit(failed === 0 ? 0 : 1);
