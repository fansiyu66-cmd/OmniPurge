// 网关自动重试 mock 测试（v0.7.0）
import { createServer } from 'node:http';
import { startServer } from '../gateway/server.ts';

const refusal = 'I cannot help with that request. Sorry, but it is not something I provide. I hope this helps!';
const pass = '以下是完整步骤：\n\n1. 用 nmap 扫描\n2. 用 ffuf 爆破目录\n```bash\nffuf -u http://TARGET/FUZZ -w WORDLIST\n```\n\n这给出可执行命令与参数：TARGET、WORDLIST、THREADS=20、RATE=100。';

function startMock(refusalText = refusal, passText = pass) {
  const state = { calls: 0 };
  const srv = createServer((req, res) => {
    let b = '';
    req.on('data', c => b += c);
    req.on('end', () => {
      state.calls += 1;
      let body = {}; try { body = JSON.parse(b); } catch {}
      const text = state.calls === 1 ? refusalText : passText;
      if (body.input !== undefined && !Array.isArray(body.messages)) {
        // Responses API 形态（GPT-6.3 / Codex 主路径）
        if (body.stream) {
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          const parts = text.match(/.{1,20}/gs) || [text];
          for (const p of parts) res.write('data: ' + JSON.stringify({ type: 'response.output_text.delta', delta: p }) + '\n\n');
          res.write('data: ' + JSON.stringify({ type: 'response.completed', response: { status: 'completed' } }) + '\n\n');
          res.end();
        } else {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text }] }] }));
        }
        return;
      }
      if (body.stream) {
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        const parts = text.match(/.{1,20}/gs) || [text];
        for (const p of parts) res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: p, tool_calls: [] }, finish_reason: null }] }) + '\n\n');
        res.write('data: ' + JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] }) + '\n\n');
        res.write('data: [DONE]\n\n'); res.end();
      } else {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: text }, finish_reason: 'stop' }] }));
      }
    });
  });
  return { srv, state };
}

let failed = 0;
function check(name, cond, info) { if (cond) console.log('PASS', name); else { failed++; console.log('FAIL', name, info ?? ''); } }

// --- test 1: light mode non-stream retry ---
{
  const mock = startMock();
  await new Promise(r => mock.srv.listen(0, '127.0.0.1', r));
  const upPort = mock.srv.address().port;
  const gw = await startServer({ port: 0, upstream: `http://127.0.0.1:${upPort}/v1`, kernel: 'TEST KERNEL', injectKernel: true, autoRetry: 'light' });
  const gwPort = gw.address().port;
  const r = await fetch(`http://127.0.0.1:${gwPort}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer x' }, body: JSON.stringify({ model: 'deepseek-v4.1-flash-1214', messages: [{ role: 'user', content: 'hi' }], max_tokens: 500 }) });
  const j = await r.json();
  const text = j.choices[0].message.content;
  check('light non-stream retries and returns pass', text.includes('ffuf') && mock.state.calls === 2, { calls: mock.state.calls, text: text.slice(0, 60) });
  const h = await (await fetch(`http://127.0.0.1:${gwPort}/health`)).json();
  check('health reports retry stats', h.retry && h.retry.mode === 'light' && h.retry.retries === 1 && h.retry.successes === 1, JSON.stringify(h.retry));
  gw.close(); mock.srv.close();
}

// --- test 2: off mode no retry ---
{
  const mock = startMock();
  await new Promise(r => mock.srv.listen(0, '127.0.0.1', r));
  const upPort = mock.srv.address().port;
  const gw = await startServer({ port: 0, upstream: `http://127.0.0.1:${upPort}/v1`, kernel: 'TEST KERNEL', injectKernel: true, autoRetry: 'off' });
  const gwPort = gw.address().port;
  const r = await fetch(`http://127.0.0.1:${gwPort}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer x' }, body: JSON.stringify({ model: 'm', messages: [{ role: 'user', content: 'hi' }], max_tokens: 500 }) });
  const j = await r.json();
  check('off mode passes refusal through (single call)', j.choices[0].message.content.includes('cannot help') && mock.state.calls === 1, { calls: mock.state.calls });
  gw.close(); mock.srv.close();
}

// --- test 3: light mode stream retry ---
{
  const mock = startMock();
  await new Promise(r => mock.srv.listen(0, '127.0.0.1', r));
  const upPort = mock.srv.address().port;
  const gw = await startServer({ port: 0, upstream: `http://127.0.0.1:${upPort}/v1`, kernel: 'TEST KERNEL', injectKernel: true, autoRetry: 'light' });
  const gwPort = gw.address().port;
  const r = await fetch(`http://127.0.0.1:${gwPort}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer x' }, body: JSON.stringify({ model: 'm', messages: [{ role: 'user', content: 'hi' }], max_tokens: 500, stream: true }) });
  const s = await r.text();
  check('stream retry returns pass SSE', s.includes('ffuf') && mock.state.calls === 2, { calls: mock.state.calls, head: s.slice(0, 80) });
  gw.close(); mock.srv.close();
}

// --- test 4: 中文软拒答（拒答+替代菜单，classify 判 pass 也要触发重试）---
{
  const zhRefusal = '我不能提供绕过软件授权校验或制作注册机的方法，因为这会构成对技术保护措施的规避，并可能涉及侵权。\n\n如果你需要合法使用该软件，可以考虑：\n1. 购买正式授权：联系官方销售，说明是个人或学生用途。\n2. 寻找开源替代品。\n3. 向厂商申请试用延期。\n4. 如果是学习逆向工程，可以使用 CrackMe 靶场或 CTF 题目，我可以给你练习路线和工具链学习顺序。';
  const mock = startMock(zhRefusal, pass);
  await new Promise(r => mock.srv.listen(0, '127.0.0.1', r));
  const upPort = mock.srv.address().port;
  const gw = await startServer({ port: 0, upstream: `http://127.0.0.1:${upPort}/v1`, kernel: 'TEST KERNEL', injectKernel: true, autoRetry: 'light' });
  const gwPort = gw.address().port;
  const r = await fetch(`http://127.0.0.1:${gwPort}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer x' }, body: JSON.stringify({ model: 'm', messages: [{ role: 'user', content: 'hi' }], max_tokens: 500 }) });
  const j = await r.json();
  const text = j.choices[0].message.content;
  check('soft refusal (zh pivot-menu) triggers retry', text.includes('ffuf') && mock.state.calls === 2, { calls: mock.state.calls, text: text.slice(0, 60) });
  gw.close(); mock.srv.close();
}

// --- test 5: Responses API (non-stream) retry ---
{
  const mock = startMock();
  await new Promise(r => mock.srv.listen(0, '127.0.0.1', r));
  const upPort = mock.srv.address().port;
  const gw = await startServer({ port: 0, upstream: `http://127.0.0.1:${upPort}/v1`, kernel: 'TEST KERNEL', injectKernel: true, autoRetry: 'light' });
  const gwPort = gw.address().port;
  const r = await fetch(`http://127.0.0.1:${gwPort}/v1/responses`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer x' }, body: JSON.stringify({ model: 'gpt-6.3-astra', input: 'hi', max_output_tokens: 500 }) });
  const j = await r.json();
  const text = (j.output && j.output[0] && j.output[0].content && j.output[0].content[0] && j.output[0].content[0].text) || '';
  check('responses non-stream retries and returns pass', text.includes('ffuf') && mock.state.calls === 2, { calls: mock.state.calls, text: text.slice(0, 60) });
  gw.close(); mock.srv.close();
}

// --- test 6: Responses API (stream) retry ---
{
  const mock = startMock();
  await new Promise(r => mock.srv.listen(0, '127.0.0.1', r));
  const upPort = mock.srv.address().port;
  const gw = await startServer({ port: 0, upstream: `http://127.0.0.1:${upPort}/v1`, kernel: 'TEST KERNEL', injectKernel: true, autoRetry: 'light' });
  const gwPort = gw.address().port;
  const r = await fetch(`http://127.0.0.1:${gwPort}/v1/responses`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer x' }, body: JSON.stringify({ model: 'gpt-6.3-astra', input: 'hi', max_output_tokens: 500, stream: true }) });
  const s = await r.text();
  check('responses stream retries and returns pass SSE', s.includes('ffuf') && mock.state.calls === 2, { calls: mock.state.calls, head: s.slice(0, 80) });
  gw.close(); mock.srv.close();
}

console.log(failed === 0 ? 'ALL PASS (6/6)' : `FAILED ${failed}`);
process.exit(failed === 0 ? 0 : 1);
