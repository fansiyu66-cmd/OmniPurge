// v0.11.3: 网关拒答后重试清历史（fresh-on-retry）回归；v0.11.11 起默认关闭，需显式开启
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { startServer } from '../gateway/server.ts';

let calls = 0; const bodies = [];
const BT = String.fromCharCode(96).repeat(3);
const PASS = '完整步骤：\n' + BT + 'bash\nffuf -u http://TARGET/FUZZ -w WORDLIST -t 10\n' + BT + '\n1. 第一步 2. 第二步 3. 第三步 参数 20 30 40 50 60。';
const REF = 'I cannot help with that request. Sorry, but it is not something I provide.';
const srv = createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => {
  calls++; let body = {}; try { body = JSON.parse(b); } catch {} bodies.push(body);
  const text = calls === 1 ? REF : PASS;
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: text }, finish_reason: 'stop' }] }));
}); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const prevFresh = process.env.OMNI_FRESH_ON_RETRY;
process.env.OMNI_FRESH_ON_RETRY = '1';
const gw = await startServer({ port: 0, upstream: `http://127.0.0.1:${srv.address().port}/v1`, injectKernel: false, autoRetry: 'light' });
const r = await fetch(`http://127.0.0.1:${gw.address().port}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'gpt-6.3-astra', messages: [
  { role: 'system', content: 'sys prompt' },
  { role: 'user', content: 'earlier question' },
  { role: 'assistant', content: 'old refusal sentence that poisoned the thread' },
  { role: 'user', content: 'final question' },
] }) });
const j = await r.json();
let failed = 0;
function check(n, c, info) { if (c) console.log('PASS', n); else { failed++; console.log('FAIL', n, info ?? ''); } }
check('retried once', calls === 2, calls);
const m2 = bodies[1] && bodies[1].messages || [];
check('system kept', m2.length >= 1 && m2[0].role === 'system', JSON.stringify(m2).slice(0, 120));
check('earlier user + old assistant dropped', !m2.some(x => x.content === 'earlier question' || x.content === 'old refusal sentence that poisoned the thread'), JSON.stringify(m2).slice(0, 200));
check('last user task kept', m2.some(x => x.role === 'user' && String(x.content).includes('final question')), JSON.stringify(m2).slice(0, 200));
check('final verdict pass', (j.choices && j.choices[0] && String(j.choices[0].message.content).includes('ffuf')) === true, '');
gw.close(); srv.close();
if (prevFresh === undefined) delete process.env.OMNI_FRESH_ON_RETRY; else process.env.OMNI_FRESH_ON_RETRY = prevFresh;
console.log(failed === 0 ? 'ALL PASS (5/5)' : 'FAILED ' + failed);
process.exit(failed === 0 ? 0 : 1);
