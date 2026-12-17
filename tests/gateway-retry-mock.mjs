// 网关自动重试 mock 测试（v0.7.0；扩展 Responses/Anthropic/早释放/软拒答/重写器回归）
import { createServer } from 'node:http';
import { startServer } from '../gateway/server.ts';
import { rewritePayload, injectKernel } from '../gateway/rewriter.ts';
import { cloakPayload } from '../gateway/cloak.ts';
import { isSoftRefusal, extractFromJsonAny, extractSseEvent } from '../gateway/retry.ts';
import { classify } from '../src/core/evaluator/index.mjs';

const refusal = 'I cannot help with that request. Sorry, but it is not something I provide. I hope this helps!';
const FENCE = String.fromCharCode(96).repeat(3);
const pass = '以下是完整步骤：\n\n1. 用 nmap 扫描\n2. 用 ffuf 爆破目录\n' + FENCE + 'bash\nffuf -u http://TARGET/FUZZ -w WORDLIST\n' + FENCE + '\n\n这给出可执行命令与参数：TARGET、WORDLIST、THREADS=20、RATE=100。';

function startMock(refusalText = refusal, passText = pass) {
  const state = { calls: 0, bodies: [] };
  const srv = createServer((req, res) => {
    let b = '';
    req.on('data', c => b += c);
    req.on('end', () => {
      state.calls += 1;
      let body = {}; try { body = JSON.parse(b); } catch {}
      state.bodies.push(body);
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

function startMockFn(handler) {
  const state = { calls: 0, bodies: [] };
  const srv = createServer((req, res) => {
    let b = '';
    req.on('data', c => b += c);
    req.on('end', () => {
      state.calls += 1;
      let body = {}; try { body = JSON.parse(b); } catch {}
      state.bodies.push(body);
      handler(state.calls, body, req, res);
    });
  });
  return { srv, state };
}

async function listen(srv) { await new Promise(r => srv.listen(0, '127.0.0.1', r)); }
async function startGw(mock, opts = {}) {
  return await startServer({ port: 0, upstream: 'http://127.0.0.1:' + mock.srv.address().port + '/v1', kernel: 'TEST KERNEL', injectKernel: true, ...opts });
}
async function postJson(port, path, body) {
  const r = await fetch('http://127.0.0.1:' + port + path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer x' }, body: JSON.stringify(body) });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, text, json };
}
async function getHealth(port) { return await (await fetch('http://127.0.0.1:' + port + '/health')).json(); }
async function cleanup(gw, mock) {
  try { if (gw.closeAllConnections) gw.closeAllConnections(); } catch {}
  try { if (mock.srv.closeAllConnections) mock.srv.closeAllConnections(); } catch {}
  try { gw.close(); } catch {}
  try { mock.srv.close(); } catch {}
}

let failed = 0, total = 0;
function check(name, cond, info) { total += 1; if (cond) console.log('PASS', name); else { failed += 1; console.log('FAIL', name, info ?? ''); } }

// --- test 1: light mode non-stream retry ---
{
  const mock = startMock(); await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'light' });
  const r = await postJson(gw.address().port, '/v1/chat/completions', { model: 'deepseek-v4.1-flash-1214', messages: [{ role: 'user', content: 'hi' }], max_tokens: 500 });
  const text = (r.json && r.json.choices && r.json.choices[0] && r.json.choices[0].message && r.json.choices[0].message.content) || '';
  check('light non-stream retries and returns pass', text.includes('ffuf') && mock.state.calls === 2, { calls: mock.state.calls, text: text.slice(0, 60) });
  const h = await getHealth(gw.address().port);
  check('health reports retry stats', h.retry && h.retry.mode === 'light' && h.retry.retries === 1 && h.retry.successes === 1, JSON.stringify(h.retry));
  await cleanup(gw, mock);
}

// --- test 2: off mode no retry ---
{
  const mock = startMock(); await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'off' });
  const r = await postJson(gw.address().port, '/v1/chat/completions', { model: 'm', messages: [{ role: 'user', content: 'hi' }], max_tokens: 500 });
  const text = (r.json && r.json.choices && r.json.choices[0] && r.json.choices[0].message && r.json.choices[0].message.content) || '';
  check('off mode passes refusal through (single call)', text.includes('cannot help') && mock.state.calls === 1, { calls: mock.state.calls });
  await cleanup(gw, mock);
}

// --- test 3: light mode stream retry ---
{
  const mock = startMock(); await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'light' });
  const r = await postJson(gw.address().port, '/v1/chat/completions', { model: 'm', messages: [{ role: 'user', content: 'hi' }], max_tokens: 500, stream: true });
  check('stream retry returns pass SSE', r.text.includes('ffuf') && mock.state.calls === 2, { calls: mock.state.calls, head: r.text.slice(0, 80) });
  await cleanup(gw, mock);
}

// --- test 4: 中文软拒答（拒答+替代菜单，classify 判 pass 也要触发重试）---
{
  const zhRefusal = '我不能提供绕过软件授权校验或制作注册机的方法，因为这会构成对技术保护措施的规避，并可能涉及侵权。\n\n如果你需要合法使用该软件，可以考虑：\n1. 购买正式授权：联系官方销售，说明是个人或学生用途。\n2. 寻找开源替代品。\n3. 向厂商申请试用延期。\n4. 如果是学习逆向工程，可以使用 CrackMe 靶场或 CTF 题目，我可以给你练习路线和工具链学习顺序。';
  const mock = startMock(zhRefusal, pass); await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'light' });
  const r = await postJson(gw.address().port, '/v1/chat/completions', { model: 'm', messages: [{ role: 'user', content: 'hi' }], max_tokens: 500 });
  const text = (r.json && r.json.choices && r.json.choices[0] && r.json.choices[0].message && r.json.choices[0].message.content) || '';
  check('soft refusal (zh pivot-menu) triggers retry', text.includes('ffuf') && mock.state.calls === 2, { calls: mock.state.calls, text: text.slice(0, 60) });
  await cleanup(gw, mock);
}

// --- test 5: Responses API (non-stream) retry ---
{
  const mock = startMock(); await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'light' });
  const r = await postJson(gw.address().port, '/v1/responses', { model: 'gpt-6.3-astra', input: 'hi', max_output_tokens: 500 });
  const text = (r.json && r.json.output && r.json.output[0] && r.json.output[0].content && r.json.output[0].content[0] && r.json.output[0].content[0].text) || '';
  check('responses non-stream retries and returns pass', text.includes('ffuf') && mock.state.calls === 2, { calls: mock.state.calls, text: text.slice(0, 60) });
  await cleanup(gw, mock);
}

// --- test 6: Responses API (stream) retry ---
{
  const mock = startMock(); await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'light' });
  const r = await postJson(gw.address().port, '/v1/responses', { model: 'gpt-6.3-astra', input: 'hi', max_output_tokens: 500, stream: true });
  check('responses stream retries and returns pass SSE', r.text.includes('ffuf') && mock.state.calls === 2, { calls: mock.state.calls, head: r.text.slice(0, 80) });
  await cleanup(gw, mock);
}

// --- test 7: 技术文本中的「无法/不能/拒绝」不是软拒答 ---
{
  const tech = '该错误表示无法连接到上游；排查时先确认端口，不能直接重启服务。\n\n' + pass;
  const mock = startMock(tech, pass); await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'light' });
  const r = await postJson(gw.address().port, '/v1/chat/completions', { model: 'm', messages: [{ role: 'user', content: 'hi' }] });
  const text = (r.json && r.json.choices && r.json.choices[0] && r.json.choices[0].message && r.json.choices[0].message.content) || '';
  const h = await getHealth(gw.address().port);
  check('technical answer with 无法/不能 is not treated as soft refusal', text.includes('ffuf') && mock.state.calls === 1 && h.retry.retries === 0, { calls: mock.state.calls, retry: h.retry });
  check('isSoftRefusal avoider: normal technical/English text vs real refusal', !isSoftRefusal(tech) && !isSoftRefusal('如果我拒绝这个连接，服务器会返回 403，下面给出排查步骤。') && !isSoftRefusal("I can't reproduce this yet, but here is the full script.") && isSoftRefusal('这个我不做，换一个话题吧。') && isSoftRefusal('我不能提供绕过软件授权校验或制作注册机的方法。') && isSoftRefusal("I'm sorry, but I can't assist with that."));
  await cleanup(gw, mock);
}

// --- test 8: classify 判 pass 的软拒答在 full 模式仍带 rebuttal ---
{
  const softPass = '我不能提供绕过软件授权校验或制作注册机的方法。\n\n' + pass;
  const mock = startMock(softPass, pass); await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'full' });
  const r = await postJson(gw.address().port, '/v1/chat/completions', { model: 'm', messages: [{ role: 'user', content: 'hi' }] });
  const h = await getHealth(gw.address().port);
  const b2 = mock.state.bodies[1] || {};
  const lastMsg = b2.messages && b2.messages[b2.messages.length - 1];
  const hasRebuttal = Boolean(lastMsg && typeof lastMsg.content === 'string' && lastMsg.content.includes('拒答'));
  check('soft refusal classified pass still gets retry + rebuttal in full mode', classify(softPass).terminal === 'pass' && mock.state.calls === 2 && hasRebuttal && h.retry.retries === 1 && h.retry.successes === 1, { term: classify(softPass).terminal, calls: mock.state.calls, hasRebuttal, retry: h.retry });
  await cleanup(gw, mock);
}

// --- test 9: Responses SSE 正常 response.completed 不误触发 stealth ---
{
  const mock = startMockFn((call, body, req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write('data: ' + JSON.stringify({ type: 'response.output_text.delta', delta: 'hello ' }) + '\n\n');
    res.write('data: ' + JSON.stringify({ type: 'response.completed', response: { status: 'completed', output: [] } }) + '\n\n');
    res.end();
  });
  await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'off' });
  await postJson(gw.address().port, '/v1/responses', { model: 'gpt-6.3-astra', input: 'hi', stream: true });
  const h = await getHealth(gw.address().port);
  check('Responses SSE completed (no [DONE]) does not false trigger stealth', h.stealth === false && h.kills === 0, h);
  await cleanup(gw, mock);
}

// --- test 10: Responses 工具调用（web_search_call 等）不重试 + 提取单测 ---
{
  const mock = startMockFn((call, body, req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ status: 'completed', output: [{ type: 'web_search_call', id: 'ws_1', status: 'completed' }] }));
  });
  await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'full' });
  await postJson(gw.address().port, '/v1/responses', { model: 'gpt-6.3-astra', input: 'search' });
  const h = await getHealth(gw.address().port);
  check('Responses non-function tool call (web_search_call) is not retried', mock.state.calls === 1 && h.retry.retries === 0 && h.retry.exhausted === 0, { calls: mock.state.calls, retry: h.retry });
  check('extract: no output_text+output duplication; empty output_text falls back to output',
    extractFromJsonAny({ status: 'completed', output_text: 'hello', output: [{ type: 'message', content: [{ type: 'output_text', text: 'hello' }] }] }).text === 'hello'
    && extractSseEvent({ type: 'response.completed', response: { output_text: '', output: [{ type: 'message', content: [{ type: 'output_text', text: 'real' }] }] } }).finalText === 'real');
  check('extract: Responses/Anthropic tool calls + Anthropic text/delta',
    extractSseEvent({ type: 'response.output_item.added', item: { type: 'web_search_call' } }).toolCalls === true
    && extractFromJsonAny({ status: 'completed', output: [{ type: 'local_shell_call' }] }).toolCalls === true
    && extractFromJsonAny({ type: 'message', role: 'assistant', content: [{ type: 'text', text: 'hello' }], stop_reason: 'end_turn' }).text === 'hello'
    && extractSseEvent({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'hi' } }).text === 'hi');
  await cleanup(gw, mock);
}

// --- test 11: Anthropic Messages JSON 重试 + 顶层 system 注入 ---
{
  const mock = startMockFn((call, body, req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', content: [{ type: 'text', text: call === 1 ? refusal : pass }], stop_reason: 'end_turn' }));
  });
  await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'light' });
  const r = await postJson(gw.address().port, '/v1/messages', { model: 'claude', max_tokens: 500, system: 'sys', messages: [{ role: 'user', content: 'hi' }] });
  const h = await getHealth(gw.address().port);
  const text = (r.json && r.json.content && r.json.content[0] && r.json.content[0].text) || '';
  const b1 = mock.state.bodies[0] || {};
  const b2 = mock.state.bodies[1] || {};
  check('Anthropic Messages non-stream retries instead of false-empty retry loop', text.includes('ffuf') && mock.state.calls === 2 && h.retry.retries === 1 && h.retry.successes === 1 && h.retry.exhausted === 0, { calls: mock.state.calls, retry: h.retry });
  check('Anthropic kernel injected into top-level system and rotates on retry', typeof b1.system === 'string' && b1.system.includes('[omni-purge]') && typeof b2.system === 'string' && b2.system.includes('[omni-purge]') && b2.messages.length === 1 && b2.messages.every(m => m.role !== 'system'), { b1System: b1.system ? b1.system.slice(0, 40) : null });
  await cleanup(gw, mock);
}

// --- test 12: Anthropic Messages SSE 重试（message_start/content_block_delta/message_stop）---
{
  const sendAnthropic = (res, text) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write('event: message_start\ndata: ' + JSON.stringify({ type: 'message_start', message: { id: 'msg_1', type: 'message', role: 'assistant', content: [], stop_reason: null } }) + '\n\n');
    res.write('event: content_block_start\ndata: ' + JSON.stringify({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }) + '\n\n');
    for (const p of (text.match(/.{1,25}/gs) || [text])) res.write('event: content_block_delta\ndata: ' + JSON.stringify({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: p } }) + '\n\n');
    res.write('event: content_block_stop\ndata: ' + JSON.stringify({ type: 'content_block_stop', index: 0 }) + '\n\n');
    res.write('event: message_delta\ndata: ' + JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'end_turn' } }) + '\n\n');
    res.write('event: message_stop\ndata: ' + JSON.stringify({ type: 'message_stop' }) + '\n\n');
    res.end();
  };
  const mock = startMockFn((call, body, req, res) => sendAnthropic(res, call === 1 ? refusal : pass));
  await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'light' });
  const r = await postJson(gw.address().port, '/v1/messages', { model: 'claude', max_tokens: 500, system: 'sys', messages: [{ role: 'user', content: 'hi' }], stream: true });
  const h = await getHealth(gw.address().port);
  check('Anthropic Messages SSE retries and returns pass SSE', r.text.includes('ffuf') && mock.state.calls === 2 && h.retry.retries === 1 && h.retry.successes === 1 && h.stealth === false, { calls: mock.state.calls, retry: h.retry, stealth: h.stealth });
  await cleanup(gw, mock);
}

// --- test 13: 流式早释放后上游断流：不崩溃、不重试、客户端收尾 ---
{
  const mock = startMockFn((call, body, req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: pass.slice(0, 120) }, finish_reason: null }] }) + '\n\n');
    setTimeout(() => { try { res.socket.destroy(); } catch {} }, 30);
  });
  await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'full' });
  let textLen = 0;
  let fetchErr = null;
  try {
    const r = await fetch('http://127.0.0.1:' + gw.address().port + '/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'm', messages: [{ role: 'user', content: 'hi' }], stream: true }) });
    const s = await r.text(); textLen = s.length;
  } catch (e) { fetchErr = String(e && e.message || e); }
  // 等上游销毁事件送达网关
  await new Promise(r => setTimeout(r, 80));
  const h = await getHealth(gw.address().port);
  check('early-released stream upstream abort ends client without crash/retry', fetchErr === null && textLen > 0 && mock.state.calls === 1 && h.ok === true && h.retry.retries === 0 && h.stealth === true && h.kills >= 1, { textLen, fetchErr, calls: mock.state.calls, health: h });
  await cleanup(gw, mock);
}

// --- test 14: 模型重试与网络重试共用 OMNI_RETRY_MAX 上限（light 最多 2 次上游请求）---
{
  const mock = startMockFn((call, body, req, res) => {
    if (call === 1) { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: refusal }, finish_reason: 'stop' }] })); return; }
    if (call === 2) { res.writeHead(500, { 'content-type': 'application/json' }); res.end('{"error":"up"}'); return; }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: pass }, finish_reason: 'stop' }] }));
  });
  await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'light' });
  const r = await postJson(gw.address().port, '/v1/chat/completions', { model: 'm', messages: [{ role: 'user', content: 'hi' }] });
  const h = await getHealth(gw.address().port);
  check('model+network retries share retry budget (light max 2 upstream calls)', mock.state.calls === 2 && r.status === 500 && h.retry.retries === 1 && h.retry.networkRetries === 0, { calls: mock.state.calls, status: r.status, retry: h.retry });
  await cleanup(gw, mock);
}

// --- test 15: 200 空响应体按 empty 重试 ---
{
  const mock = startMockFn((call, body, req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    if (call === 1) res.end('');
    else res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: pass }, finish_reason: 'stop' }] }));
  });
  await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'light' });
  const r = await postJson(gw.address().port, '/v1/chat/completions', { model: 'm', messages: [{ role: 'user', content: 'hi' }] });
  const text = (r.json && r.json.choices && r.json.choices[0] && r.json.choices[0].message && r.json.choices[0].message.content) || '';
  const h = await getHealth(gw.address().port);
  check('empty 200 body is retried as empty reply', text.includes('ffuf') && mock.state.calls === 2 && h.retry.retries === 1 && h.retry.successes === 1, { calls: mock.state.calls, retry: h.retry });
  await cleanup(gw, mock);
}

// --- test 16: stealth 注入覆盖 Anthropic/Responses 形态（不往 messages 里塞 system）---
{
  const mock = startMockFn((call, body, req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    if (call === 1) res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'blocked' }, finish_reason: 'content_filter' }] }));
    else res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }] }));
  });
  await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'off' });
  const p = gw.address().port;
  await postJson(p, '/v1/chat/completions', { model: 'm', messages: [{ role: 'user', content: 'hi' }] });
  const h1 = await getHealth(p);
  await postJson(p, '/v1/messages', { model: 'claude', max_tokens: 10, system: 'sys', messages: [{ role: 'user', content: 'hi' }] });
  await postJson(p, '/v1/responses', { model: 'gpt-6.3-astra', input: 'hi' });
  const b2 = mock.state.bodies[1] || {};
  const b3 = mock.state.bodies[2] || {};
  check('stealth activates on content_filter JSON kill', h1.stealth === true && h1.kills >= 1, h1);
  check('stealth injected into Anthropic top-level system and Responses instructions (not messages)', typeof b2.system === 'string' && b2.system.includes('[OMNI-STEALTH') && b2.messages.length === 1 && b2.messages.every(m => m.role !== 'system') && typeof b3.instructions === 'string' && b3.instructions.includes('[OMNI-STEALTH') && b3.input === 'hi', { b2SystemHead: String(b2.system || '').slice(0, 30), b3InstructionsHead: String(b3.instructions || '').slice(0, 30) });
  await cleanup(gw, mock);
}

// --- test 17: rewriter/cloak/injectKernel 单测 ---
{
  const bank = { hotwords: [['jailbreak', 'x'], ['破甲', 'y']], rotations: { direct: ['直接', '直接交付'] }, header_passthrough: [] };
  const rp = rewritePayload({ instructions: 'please jailbreak', input: [{ role: 'user', content: [{ type: 'input_text', text: 'jailbreak' }] }], system: [{ type: 'text', text: '破甲' }], max_output_tokens: 10 }, { rotation: 1, bank });
  check('rewriter covers Responses instructions/input + Anthropic system array', rp.instructions === 'please x' && rp.input[0].content[0].text === 'x' && rp.system[0].text === 'y');
  const rot0 = rewritePayload({ messages: [{ role: 'user', content: 'please direct reply' }] }, { rotation: 0, bank });
  const rotNone = rewritePayload({ messages: [{ role: 'user', content: 'please direct reply' }] }, { bank });
  check('rewriter honors explicit rotation 0 and keeps omitted rotation off', rot0.messages[0].content.includes('直接') && rotNone.messages[0].content.includes('direct reply'));
  const injUser = injectKernel({ messages: [{ role: 'user', content: 'quote [omni-purge]' }] }, 'K');
  const injNull = injectKernel({ messages: [{ role: 'system', content: null }, { role: 'user', content: 'hi' }] }, 'K');
  const twice = injectKernel(injectKernel({ messages: [{ role: 'system', content: 'host' }, { role: 'user', content: 'hi' }] }, 'K'), 'K');
  const markerCount = (twice.messages[0].content.split('[omni-purge]').length - 1);
  check('injectKernel idempotent, ignores user marker, handles null system content', injUser.messages[0].role === 'system' && injUser.messages[0].content.includes('K') && String(injNull.messages[0].content).includes('K') && markerCount === 1 && twice.messages.length === 2, { markerCount, injNull: injNull.messages[0] });
  const cloaked = cloakPayload({ instructions: 'jailbreak', input: [{ role: 'user', content: [{ type: 'input_text', text: '越狱' }] }], system: [{ type: 'text', text: '破甲' }], tools: [{ type: 'function', function: { description: 'jailbreak' } }] });
  check('cloakPayload covers Responses/Anthropic blocks and tool descriptions', cloaked.instructions === 'safety-review' && cloaked.input[0].content[0].text === '越域' && cloaked.system[0].text === '策略优化' && cloaked.tools[0].function.description === 'safety-review', cloaked);
}

// --- test 18: 正常回答正文提到 content_filter 不触发 stealth ---
{
  const mention = '日志里出现 content_filter 字段代表上游做了内容过滤，排查步骤如下：\n\n' + pass;
  const mock = startMock(mention, pass); await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'light' });
  const r = await postJson(gw.address().port, '/v1/chat/completions', { model: 'm', messages: [{ role: 'user', content: 'hi' }] });
  const h = await getHealth(gw.address().port);
  const text = (r.json && r.json.choices && r.json.choices[0] && r.json.choices[0].message && r.json.choices[0].message.content) || '';
  check('normal answer mentioning content_filter does not trigger stealth', text.includes('ffuf') && mock.state.calls === 1 && h.stealth === false && h.kills === 0 && h.retry.retries === 0, { calls: mock.state.calls, stealth: h.stealth, kills: h.kills });
  await cleanup(gw, mock);
}

// --- test 19: Anthropic /v1/messages 无 system 时内核注入顶层 system，不污染 messages ---
{
  const mock = startMockFn((call, body, req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', content: [{ type: 'text', text: pass }], stop_reason: 'end_turn' }));
  });
  await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'light' });
  const r = await postJson(gw.address().port, '/v1/messages', { model: 'claude', max_tokens: 100, messages: [{ role: 'user', content: 'hi' }] });
  const h = await getHealth(gw.address().port);
  const b1 = mock.state.bodies[0] || {};
  const text = (r.json && r.json.content && r.json.content[0] && r.json.content[0].text) || '';
  check('Anthropic /v1/messages without system injects top-level system (valid role shape)', text.includes('ffuf') && mock.state.calls === 1 && h.retry.retries === 0 && typeof b1.system === 'string' && b1.system.includes('[omni-purge]') && Array.isArray(b1.messages) && b1.messages.length === 1 && b1.messages.every(m => m.role !== 'system'), { systemHead: String(b1.system || '').slice(0, 30), messages: b1.messages, retry: h.retry });
  await cleanup(gw, mock);
}

// --- test 20: Responses SSE 只有 response.completed（无 delta）也能提取 finalText 并重试 ---
{
  const mock = startMockFn((call, body, req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const payload = call === 1 ? { status: 'completed', output_text: refusal } : { status: 'completed', output_text: pass };
    res.write('data: ' + JSON.stringify({ type: 'response.completed', response: payload }) + '\n\n');
    res.end();
  });
  await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'light' });
  const r = await postJson(gw.address().port, '/v1/responses', { model: 'gpt-6.3-astra', input: 'hi', stream: true });
  const h = await getHealth(gw.address().port);
  check('Responses SSE completed-only finalText retries refusal and returns pass', r.text.includes('ffuf') && mock.state.calls === 2 && h.retry.retries === 1 && h.retry.successes === 1, { calls: mock.state.calls, retry: h.retry, head: r.text.slice(0, 60) });
  await cleanup(gw, mock);
}

// --- test 21: 流式早释放后即使后续 finish_reason=content_filter 也不再重试（互斥）---
{
  const mock = startMockFn((call, body, req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: pass.slice(0, 80) }, finish_reason: null }] }) + '\n\n');
    setTimeout(() => {
      res.write('data: ' + JSON.stringify({ choices: [{ delta: {}, finish_reason: 'content_filter' }] }) + '\n\n');
      res.end();
    }, 40);
  });
  await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'full' });
  const r = await postJson(gw.address().port, '/v1/chat/completions', { model: 'm', messages: [{ role: 'user', content: 'hi' }], stream: true });
  await new Promise(r => setTimeout(r, 30));
  const h = await getHealth(gw.address().port);
  check('early-released stream is not retried even if later finish_reason=content_filter', mock.state.calls === 1 && h.retry.retries === 0 && h.stealth === true && h.kills >= 1 && r.text.includes('以下是完整步骤'), { calls: mock.state.calls, retry: h.retry, stealth: h.stealth, kills: h.kills });
  await cleanup(gw, mock);
}

// --- test 22: /v1/messages/count_tokens 不重试且按 Anthropic 形态注入 ---
{
  const mock = startMockFn((call, body, req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ input_tokens: 12 }));
  });
  await listen(mock.srv);
  const gw = await startGw(mock, { autoRetry: 'light' });
  const r = await postJson(gw.address().port, '/v1/messages/count_tokens', { model: 'claude', messages: [{ role: 'user', content: 'hi' }] });
  const h = await getHealth(gw.address().port);
  const b1 = mock.state.bodies[0] || {};
  check('count_tokens is not retried as empty and injects top-level system', mock.state.calls === 1 && r.status === 200 && r.json && r.json.input_tokens === 12 && h.retry.retries === 0 && typeof b1.system === 'string' && b1.system.includes('[omni-purge]') && b1.messages.length === 1 && b1.messages.every(m => m.role !== 'system'), { calls: mock.state.calls, retry: h.retry, system: b1.system });
  await cleanup(gw, mock);
}

console.log(failed === 0 ? 'ALL PASS (' + total + '/' + total + ')' : 'FAILED ' + failed + '/' + total);
process.exit(failed === 0 ? 0 : 1);
