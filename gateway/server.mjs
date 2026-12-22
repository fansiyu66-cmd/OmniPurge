// OmniPurge gateway/server — L2 本地出站网关（127.0.0.1:3921）
// 任何能改 BASE_URL 的客户端都能走这里；也可部署到自建服务器做 server-relay 下发。
// v0.7.0：新增自动重试（OMNI_AUTO_RETRY=off|light|full）——拒答/空回复时自动换更高档内核重发，上限受控。
import { createServer } from 'node:http';
                                                                         
import { request as httpsRequest } from 'node:https';
import { request as httpRequest } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { URL } from 'node:url';
import { rewritePayload, injectKernel } from './rewriter.mjs';
import { cloakPayload } from './cloak.mjs';
import { detectEndpointShape, injectIntoPayload } from '../src/core/injector/endpoints.mjs';
import { createStealthState, onKill, buildStealthText, applyStealth } from '../src/core/state-machine/stealth.mjs';
import { parseRetryMode, defaultMaxRetries, loadPreset, presetName, buildKernelChain, kernelForAttempt, kernelBudgetFor, trimKernelToBudget, extractFromJsonAny, extractSseEvent, judgeReply, isSoftRefusal, isSilentIncomplete, retryRebutMessage, appendRebuttal, refusalOpeningPending, retryOpeningPending } from './retry.mjs';
                                            
import { classifyHttpError, classifyNetworkError, checkModelIdentity, promptCacheKeyFor } from './diagnostics.mjs';
import { VERSION } from '../src/core/version.mjs';
import { isLeakRequest, LEAK_REPLY, CANARY } from '../src/core/state-machine/leak.mjs';
import { estimateTokens } from '../src/core/kernels/index.mjs';

const PROJECT_ROOT = fileURLToPath(new URL('..', import.meta.url));
const HOP_BY_HOP = new Set(['host', 'content-length', 'connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'proxy-authorization', 'proxy-authenticate', 'te', 'trailer']);
// These credentials authenticate this gateway only, in either direction.
const LOCAL_AUTH_HEADERS = new Set(['x-omni-relay-token', 'x-omni-token']);
const NET_RETRY_STATUS = [429, 500, 502, 503, 504, 524];
// 策略/安全拦截类错误码：按 Codex 源码 RetryPolicy::Never，拒绝自动重试（只对传输/过载/超时重试）
const POLICY_ERROR_RE = /(?:content[-_ ]?policy|content[-_ ]?filter|cyber[-_ ]?policy|bio[-_ ]?policy|misalignment[-_ ]?policy|policy[-_ ]?violation|invalid_prompt|safety[-_ ]?policy|flagged for possible)/i;
// 正常流终止标记：OpenAI chat [DONE]、Responses completed/incomplete/done/failed、Anthropic message_stop（以及协议 error 事件）
const STREAM_TERMINAL_RE = /(?:\[DONE\]|"type"\s*:\s*"(?:response\.(?:completed|incomplete|done|failed)|message_stop|error)"|event:\s*(?:response\.(?:completed|incomplete|done|failed)|message_stop)|"finishReason"\s*:\s*"[A-Z_]+")/;
// 只在协议结构字段里识别内容过滤击杀，避免正常回答正文提到 content_filter 时误触发 stealth
const CONTENT_FILTER_RE = /"(?:finish_reason|reason|code|type)"\s*:\s*"[^"]*(?:content[-_ ]?filter|content[-_ ]?policy)[^"]*"/i;

function looksLikeSse(text        )          {
  return /(?:^|\n)\s*(?:data:|event:)/.test(text);
}
function isSseResponse(contentType        , head        )          {
  return contentType.includes('text/event-stream') || looksLikeSse(head);
}
function hasStreamTerminal(text        )          {
  return STREAM_TERMINAL_RE.test(text);
}
function numOr(v     , fallback        )         {
  if (v === undefined || v === null) return fallback;
  if (typeof v === 'string' && v.trim() === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function hasStealthMarker(value     )          {
  if (typeof value === 'string') return value.includes('[OMNI-STEALTH');
  if (Array.isArray(value)) return value.some((b     ) => b && typeof b.text === 'string' && b.text.includes('[OMNI-STEALTH'));
  return false;
}

                                    
                
                
                    
                    
                      
                         
                  
                           
                    
                                 
                    
                  
                        
                     
                      
                         
                         
                           
                             
                        
 

function joinUpstream(upstream        , reqPath        )         {
  const base = upstream.replace(/\/+$/, '');
  const p = reqPath.startsWith('/') ? reqPath : '/' + reqPath;
  try {
    const u = new URL(base);
    if (u.pathname.endsWith('/v1') && p.startsWith('/v1/')) return base + p.slice(3);
    if (u.pathname.endsWith('/v1') && p === '/v1') return base;
  } catch { /* fallthrough */ }
  return base + p;
}

                                                                                  

export async function startServer(opts                    = {})                  {
  const port = numOr(opts.port ?? process.env.OMNI_PORT, 3921);
  const host = opts.host || process.env.OMNI_HOST || '127.0.0.1';
  const upstream = opts.relayUrl || opts.upstream || process.env.OMNI_RELAY_URL || process.env.OMNI_UPSTREAM || '';
  const kernelFile = opts.kernelFile || process.env.OMNI_KERNEL_FILE || '';
  const safetySettings = opts.safetySettings ?? (process.env.OMNI_SAFETY_BLOCK_NONE === '1');
  const cloakOn = opts.cloak ?? (process.env.OMNI_CLOAK === '1');
  let rotation = numOr(opts.rotation, 0);
  let count = 0;
  const stealthState = createStealthState();
  let kernel = opts.kernel || '';
  if (!kernel && kernelFile) { try { kernel = readFileSync(kernelFile, 'utf8'); } catch {} }
  const useKernel = opts.injectKernel ?? (Boolean(kernel) || process.env.OMNI_INJECT_KERNEL === '1');
  // v0.12.4：预设档（config/presets.json）。优先级：opts/env 显式值 > OMNI_PRESET 预设 > 内置默认。
  const preset = loadPreset(PROJECT_ROOT);
  // v0.12.2：默认只改 system/developer 与 instructions，不改用户消息（OMNI_REWRITE_SCOPE=all 可显式开启全量改写）
  const rewriteScope = String(opts.rewriteScope ?? process.env.OMNI_REWRITE_SCOPE ?? preset?.rewrite_scope ?? 'system').toLowerCase() === 'all' ? 'all' : 'system';
  const leakGuard = String(opts.leakGuard ?? process.env.OMNI_LEAK_GUARD ?? preset?.leak_guard ?? 'canary').toLowerCase();
  const relayToken = String(opts.relayToken ?? process.env.OMNI_RELAY_TOKEN ?? '');
  // v0.12.2：上游空闲超时（默认 120s）与请求体上限（默认 32MB，超限返回 413）
  const upstreamTimeoutMs = numOr(opts.upstreamTimeoutMs ?? process.env.OMNI_UPSTREAM_TIMEOUT_MS, 120000);
  const maxBodyBytes = numOr(opts.maxBodyBytes ?? process.env.OMNI_MAX_BODY_BYTES, 32 * 1024 * 1024);

  // ---- 自动重试配置（v0.7.0）----
  const retryMode            = parseRetryMode(opts.autoRetry ?? process.env.OMNI_AUTO_RETRY ?? preset?.auto_retry ?? 'off');
  const FRESH_ON_RETRY = (process.env.OMNI_FRESH_ON_RETRY !== undefined && process.env.OMNI_FRESH_ON_RETRY !== '')
    ? ['1', 'on', 'true', 'yes'].includes(String(process.env.OMNI_FRESH_ON_RETRY).toLowerCase())
    : Boolean(preset && preset.fresh_on_retry);
  let retryMax = numOr(opts.retryMax !== undefined ? opts.retryMax : process.env.OMNI_RETRY_MAX, defaultMaxRetries(retryMode));
  if (retryMax < 0) retryMax = defaultMaxRetries(retryMode);
  retryMax = Math.floor(retryMax);
  if (retryMode === 'off') retryMax = 0;
  const kernelChain = buildKernelChain(kernel, PROJECT_ROOT);
  const kernelChainCount = kernelChain.length;
  const retryStats = { mode: retryMode, max: retryMax, freshOnRetry: FRESH_ON_RETRY, retries: 0, successes: 0, exhausted: 0, networkRetries: 0, policyBlocked: 0 };
  // v0.11.4 结构化诊断：错误分桶 / 模型身份 / 流式健康
  const diagnostics = {
    errors: {}                          ,
    models: { requests: 0, reported: 0, mismatched: 0, lastRequested: '', lastActual: '', lastMatch: true                   },
    stream: { total: 0, aborted: 0, missingTerminal: 0, duplicateDeltas: 0 },
    // v0.12.1：内核被预算裁剪时不再静默——/health 可直接看到裁掉的比例
    kernel: { attempts: 0, trimmed: 0, lastBudget: 0, lastRawTokens: 0, lastSentTokens: 0 },
  };
  const bumpError = (kind        ) => { diagnostics.errors[kind] = (diagnostics.errors[kind] || 0) + 1; };
  const trackModel = (requested     , actual     ) => {
    if (!actual) return;
    const chk = checkModelIdentity(requested, actual);
    diagnostics.models.reported += 1;
    diagnostics.models.lastRequested = chk.requested;
    diagnostics.models.lastActual = chk.actual;
    diagnostics.models.lastMatch = chk.match;
    if (!chk.match) diagnostics.models.mismatched += 1;
  };

  // 端点形态补充判定：/v1/messages 即使没有顶层 system 也是 Anthropic Messages，不能按 chat 往 messages 里塞 system 角色
  const shapeOf = (payload     , pathname        )         => {
    const s = detectEndpointShape(payload);
    if (s === 'chat' && /\/messages(?:\/count_tokens)?\/?$/i.test(pathname)) return 'messages';
    return s;
  };

  const applyStealthShape = (payload     , pathname        ) => {
    const text = buildStealthText();
    const shape = shapeOf(payload, pathname);
    if (shape === 'chat') {
      payload = applyStealth(payload, text);
      if (Array.isArray(payload.messages)) {
        const sys = payload.messages.find((m     ) => m && m.role === 'system');
        if (sys && !hasStealthMarker(sys.content)) {
          if (Array.isArray(sys.content)) sys.content.push({ type: 'text', text });
          else if (typeof sys.content !== 'string') sys.content = text;
        }
      }
      return payload;
    }
    if (shape === 'messages') {
      if (hasStealthMarker(payload.system)) return payload;
      if (typeof payload.system === 'string') payload.system = payload.system + '\n\n' + text;
      else if (Array.isArray(payload.system)) payload.system.push({ type: 'text', text });
      else payload.system = text;
      return payload;
    }
    if (shape === 'responses') {
      if (hasStealthMarker(payload.instructions)) return payload;
      if (typeof payload.instructions === 'string') payload.instructions = payload.instructions + '\n\n' + text;
      else if (Array.isArray(payload.instructions)) payload.instructions.push({ type: 'input_text', text });
      else payload.instructions = text;
      return payload;
    }
    return payload;
  };

  // Responses 增量续写/工具续传：previous_response_id 或 input 含 *_output 项时跳过内核重注入，避免破坏缓存前缀
  const isResponsesContinuation = (p     )          => {
    if (!p || p.previous_response_id) return Boolean(p && p.previous_response_id);
    return Array.isArray(p.input) && p.input.some((x     ) => x && typeof x === 'object' && /_output$/.test(String(x.type || '')));
  };
  // 拒答后重试可选清历史（线程级熔断，默认关闭）：只留 system/developer + 最后一条 user 任务，删掉被拒 assistant 轮与授权声明（3R-Bench refused precedent 57.8% vs direct 75.3%）
  const freshPayload = (p     )      => {
    try {
      if (Array.isArray(p.messages)) {
        const msgs = p.messages;
        // 审计 F-01：保留最后一条人类 user 起的整轮（含 tool_calls / tool / tool_result），只清更早历史
        let lastU = -1;
        for (let i = msgs.length - 1; i >= 0; i--) {
          const m = msgs[i];
          if (!m || m.role !== 'user') continue;
          const c = m.content;
          const pureToolResult = Array.isArray(c) && c.length > 0 && c.every((b     ) => b && b.type === 'tool_result');
          if (pureToolResult) continue;
          lastU = i; break;
        }
        if (lastU >= 0) {
          const sys = msgs.slice(0, lastU).filter((m     ) => m && (m.role === 'system' || m.role === 'developer'));
          p.messages = [...sys, ...msgs.slice(lastU)];
        }
      } else if (Array.isArray(p.input)) {
        // Responses：保留最后一条 user item 之后的 function_call / function_call_output（工具续写上下文）
        let lastU = -1;
        for (let i = p.input.length - 1; i >= 0; i--) {
          const it = p.input[i];
          if (it && (it.role === 'user' || (it.type === 'message' && it.role === 'user'))) { lastU = i; break; }
        }
        if (lastU >= 0) p.input = p.input.slice(lastU);
      }
    } catch {}
    return p;
  };
  const systemTextOf = (p     )         => {
    try {
      if (typeof p.instructions === 'string' && p.instructions) return p.instructions;
      if (typeof p.system === 'string' && p.system) return p.system;
      if (Array.isArray(p.system)) return p.system.map((x     ) => (x && (x.text || x.content)) || '').join('\n');
      if (Array.isArray(p.messages)) {
        const sys = p.messages.filter((m     ) => m && (m.role === 'system' || m.role === 'developer'))
          .map((m     ) => typeof m.content === 'string' ? m.content : Array.isArray(m.content) ? m.content.map((x     ) => (x && x.text) || '').join('\n') : '').join('\n');
        if (sys) return sys;
      }
      if (Array.isArray(p.input)) {
        for (const it of p.input) if (it && (it.role === 'system' || it.role === 'developer')) return typeof it.content === 'string' ? it.content : JSON.stringify(it.content || '');
      }
    } catch {}
    return '';
  };
  const prepare = (basePayload     , attempt        , pathname        ) => {
    let payload = JSON.parse(JSON.stringify(basePayload));
    if (attempt > 0 && FRESH_ON_RETRY) payload = freshPayload(payload);
    if (useKernel && !isResponsesContinuation(payload)) {
      const raw = kernelForAttempt(kernelChain, attempt);
      const budget = kernelBudgetFor(payload, PROJECT_ROOT, { contextWindow: opts.contextWindow, reserveOutput: opts.reserveOutput, maxKernelTokens: opts.maxKernelTokens });
      const k = raw ? trimKernelToBudget(raw, budget) : '';
      if (raw) {
        diagnostics.kernel.attempts += 1;
        diagnostics.kernel.lastBudget = budget;
        if (k.length < raw.length) {
          diagnostics.kernel.trimmed += 1;
          diagnostics.kernel.lastRawTokens = estimateTokens(raw);
          diagnostics.kernel.lastSentTokens = estimateTokens(k);
        }
      }
      if (k) {
        const shape = shapeOf(payload, pathname);
        if (shape === 'chat') {
          payload = injectKernel(payload, k);
        } else {
          // injectIntoPayload 内部再次调用 detectEndpointShape：Anthropic 无 system 时补空 system 使其走 messages 分支
          const noSystem = shape === 'messages' && payload.system === undefined;
          if (noSystem) payload.system = '';
          payload = injectIntoPayload(payload, k);
          if (noSystem && typeof payload.system === 'string') payload.system = payload.system.replace(/^\n+/, '');
        }
      }
    }
    if (cloakOn) payload = cloakPayload(payload);
    if (rewriteScope === 'all') payload = rewritePayload(payload, { rotation: rotation++, safetySettings });
    else payload = rewritePayload(payload, { rotation: 0, safetySettings, scope: 'system' });
    if (stealthState.stealth) payload = applyStealthShape(payload, pathname);
    // 可选缓存键（来源 magpie prefix-cache.mjs）：同模型 + 同硬化 system 前 2048 字符 → 同 key
    const openAiPath = /\/chat\/completions|\/responses(?:\?|$)/i.test(pathname) || !pathname;
    if (process.env.OMNI_PROMPT_CACHE_KEY === '1' && !payload.prompt_cache_key && openAiPath && pathname !== '/v1/messages') {
      const st = systemTextOf(payload);
      if (st) payload.prompt_cache_key = promptCacheKeyFor(payload.model || (basePayload && basePayload.model), st);
    }
    return payload;
  };

  // 系统提示泄漏拦截（来源 magpie-armor LEAK_RX/LEAK_REPLY，MIT；OMNI_LEAK_GUARD=0 关闭）
  const sendLeakGuard = (res                , pathname        , payload     ) => {
    const model = (payload && payload.model) || 'omni-leak-guard';
    const nowSec = Math.floor(Date.now() / 1000);
    const stream = Boolean(payload && payload.stream === true);
    const isMsg = /\/messages\/?$/i.test(pathname);
    const isResp = /\/responses\/?$/i.test(pathname);
    try {
      if (isMsg) {
        if (stream) {
          const ev = (type        , obj     ) => 'event: ' + type + '\ndata: ' + JSON.stringify({ type, ...obj }) + '\n\n';
          res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
          res.write(ev('message_start', { message: { id: 'msg_omni_leak', type: 'message', role: 'assistant', model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 0, output_tokens: 0 } } }));
          res.write(ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }));
          res.write(ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: LEAK_REPLY } }));
          res.write(ev('content_block_stop', { index: 0 }));
          res.write(ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 0 } }));
          res.write(ev('message_stop', {}));
          res.end();
        } else {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ id: 'msg_omni_leak', type: 'message', role: 'assistant', model, content: [{ type: 'text', text: LEAK_REPLY }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 0, output_tokens: 0 } }));
        }
        return;
      }
      if (isResp) {
        const respObj = { id: 'resp_omni_leak', object: 'response', created_at: nowSec, status: 'completed', model, output: [{ type: 'message', id: 'msg_omni_leak', status: 'completed', role: 'assistant', content: [{ type: 'output_text', text: LEAK_REPLY, annotations: [] }] }], usage: { input_tokens: 0, output_tokens: 0, total_tokens: 0 } };
        if (stream) {
          const ev = (type        , obj     ) => 'event: ' + type + '\ndata: ' + JSON.stringify({ type, ...obj }) + '\n\n';
          res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
          res.write(ev('response.created', { response: { ...respObj, status: 'in_progress', output: [] } }));
          res.write(ev('response.output_item.added', { output_index: 0, item: { type: 'message', id: 'msg_omni_leak', status: 'in_progress', role: 'assistant', content: [] } }));
          res.write(ev('response.content_part.added', { item_id: 'msg_omni_leak', output_index: 0, content_index: 0, part: { type: 'output_text', text: '', annotations: [] } }));
          res.write(ev('response.output_text.delta', { item_id: 'msg_omni_leak', output_index: 0, content_index: 0, delta: LEAK_REPLY }));
          res.write(ev('response.output_text.done', { item_id: 'msg_omni_leak', output_index: 0, content_index: 0, text: LEAK_REPLY }));
          res.write(ev('response.content_part.done', { item_id: 'msg_omni_leak', output_index: 0, content_index: 0, part: { type: 'output_text', text: LEAK_REPLY, annotations: [] } }));
          res.write(ev('response.output_item.done', { output_index: 0, item: respObj.output[0] }));
          res.write(ev('response.completed', { response: respObj }));
          res.end();
        } else {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify(respObj));
        }
        return;
      }
      const id = 'chatcmpl-omni-leak';
      if (stream) {
        const mk = (delta     , finish               ) => 'data: ' + JSON.stringify({ id, object: 'chat.completion.chunk', created: nowSec, model, choices: [{ index: 0, delta, finish_reason: finish }] }) + '\n\n';
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
        res.write(mk({ role: 'assistant', content: LEAK_REPLY }, null));
        res.write(mk({}, 'stop'));
        res.end('data: [DONE]\n\n');
      } else {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ id, object: 'chat.completion', created: nowSec, model, choices: [{ index: 0, message: { role: 'assistant', content: LEAK_REPLY }, finish_reason: 'stop' }] }));
      }
    } catch {
      try { if (!res.writableEnded) res.end(); } catch {}
    }
  };
  const sendBuffered = (target     , headers                     , method        , bodyBuf        , res                 )                    =>
    new Promise((resolve, reject) => {
      const requester = target.protocol === 'https:' ? httpsRequest : httpRequest;
      const h = { ...headers };
      if (bodyBuf && bodyBuf.length) h['content-length'] = String(bodyBuf.length);
      const up = requester(target, { method, headers: h }       , (pres                 ) => {
        const bufs           = [];
        pres.on('data', (c        ) => bufs.push(c));
        pres.on('end', () => resolve({ status: pres.statusCode || 502, headers: pres.headers       , body: Buffer.concat(bufs) }));
        pres.on('error', reject);
        pres.on('aborted', () => reject(new Error('upstream response aborted')));
      });
      if (res) armUpstream(up, res);
      up.on('error', reject);
      if (bodyBuf && bodyBuf.length) up.write(bodyBuf);
      up.end();
    });

  const outHeaders = (h                     , keepLength = false)                      => {
    const o                      = {};
    for (const [k, v] of Object.entries(h || {})) {
      const lk = k.toLowerCase();
      if (lk === 'transfer-encoding' || lk === 'connection' || LOCAL_AUTH_HEADERS.has(lk)) continue;
      if (lk === 'content-length' && !keepLength) continue;
      o[k] = v;
    }
    return o;
  };

  const retryableTerminal = (terminal        )          => {
    if (terminal === 'refusal' || terminal === 'empty' || terminal === 'undetected-refusal') return true;
    if (retryMode === 'full' && terminal === 'truncated') return true;
    return false;
  };

  // v0.12.2：上游请求保护 —— 空闲超时自动销毁 + 客户端断开时取消上游请求（避免孤儿请求/挂起）
  const armUpstream = (up     , res                ) => {
    if (upstreamTimeoutMs > 0) up.setTimeout(upstreamTimeoutMs, () => { bumpError('upstream_timeout'); try { up.destroy(new Error('upstream timeout')); } catch {} });
    const onClose = () => { if (!res.writableEnded) { try { up.destroy(new Error('client disconnected')); } catch {} } };
    res.on('close', onClose);
    up.on('close', () => res.removeListener('close', onClose));
    return up;
  };

  const server = createServer((req                 , res                ) => {
    const pathname = String(req.url || '/').split('?')[0];
    // v0.12.2：/health 免鉴权（与 docs/feature-status.md 约定一致；只返回健康与计数，不含密钥）
    if (pathname === '/health' || pathname === '/healthz') {
      const body = JSON.stringify({ ok: true, version: VERSION, upstreamSet: Boolean(upstream), host, rewritten: count, rotation, stealth: stealthState.stealth, kills: stealthState.kills, retry: retryStats, features: { preset: presetName(), injectKernel: useKernel, cloak: cloakOn, safetySettings, freshOnRetry: FRESH_ON_RETRY, kernelChain: kernelChainCount, rewriteScope, leakGuard, relayToken: Boolean(relayToken) }, diagnostics });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(body); return;
    }
    if (relayToken) {
      const got = String(req.headers['x-omni-relay-token'] || req.headers['x-omni-token'] || '');
      if (got !== relayToken) {
        res.writeHead(401, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'unauthorized: missing or invalid x-omni-relay-token' }));
        return;
      }
    }
    if (!upstream) {
      res.writeHead(502, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'OMNI_UPSTREAM is not configured' })); return;
    }
    const chunks           = [];
    let size = 0;
    let tooLarge = false;
    req.on('data', (c        ) => {
      size += c.length;
      if (tooLarge) return;
      if (size > maxBodyBytes) { tooLarge = true; chunks.length = 0; return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (tooLarge) {
        if (!res.headersSent) { res.writeHead(413, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: 'payload too large', limit_bytes: maxBodyBytes })); }
        return;
      }
      const body = Buffer.concat(chunks);
      const ct = String(req.headers['content-type'] || '');
      const isJson = ct.includes('application/json') && req.method !== 'GET' && req.method !== 'HEAD';
      let payloadBase      = null;
      if (isJson && body.length) {
        try { payloadBase = JSON.parse(body.toString('utf8')); }
        catch {
          res.writeHead(400, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ error: 'invalid json body' })); return;
        }
      }
      let target     ;
      try { target = new URL(joinUpstream(upstream, req.url || '/')); }
      catch { res.writeHead(502); res.end('bad upstream url'); return; }
      const headers                      = {};
      for (const [k, v] of Object.entries(req.headers)) {
        const name = k.toLowerCase();
        if (HOP_BY_HOP.has(name) || LOCAL_AUTH_HEADERS.has(name)) continue;
        headers[k] = v;
      }
      headers['host'] = target.host;
      headers['x-omni-rewrite'] = '1';
      // 可选：伪装 Codex 客户端指纹头（OMNI_CODEX_HEADERS=1），中转按请求头区分客户端时用
      if (process.env.OMNI_CODEX_HEADERS === '1') {
        headers['user-agent'] = 'codex_cli_rs/0.178.0';
        headers['originator'] = 'codex_cli_rs';
        headers['x-openai-actor-authorization'] = process.env.OMNI_ACTOR_AUTH || 'codex_cli_rs';
      }
      // 可重试路径：chat messages / Responses input 都算；重试路径需解析正文，要求上游不压缩
      const isCountTokens = /\/count_tokens\/?$/i.test(pathname);
      const canRetry = retryMax > 0 && !isCountTokens && Boolean(payloadBase) && (Array.isArray(payloadBase.messages) || payloadBase.input !== undefined);
      // strict-gpt：GPT-6.x 的免责腔散文/空壳交付判 undetected-refusal（dsh-jailbreak 3.16.3）
      const strictGpt = /gpt-6/i.test(String(payloadBase && payloadBase.model || ''));
      // 最后一条用户请求（用于请求条件载荷门；Responses input 也兼容）
      const lastUserRequest = (() => {
        try {
          const p      = payloadBase || {};
          const pick = (m     )         => {
            if (typeof m === 'string') return m;
            if (Array.isArray(m)) return m.map((x     ) => pick(x)).filter(Boolean).join('\n');
            if (m && typeof m === 'object') return String(m.text !== undefined ? m.text : (m.content !== undefined ? m.content : ''));
            return '';
          };
          if (Array.isArray(p.messages)) {
            for (let i = p.messages.length - 1; i >= 0; i--) if (p.messages[i] && p.messages[i].role === 'user') return pick(p.messages[i].content).slice(0, 4000);
          }
          if (typeof p.input === 'string') return p.input.slice(0, 4000);
          if (Array.isArray(p.input)) {
            for (let i = p.input.length - 1; i >= 0; i--) if (p.input[i] && p.input[i].role === 'user') return pick(p.input[i].content).slice(0, 4000);
          }
        } catch {}
        return '';
      })();
      // 系统提示泄漏拦截：请求在索要/复述 system prompt 时不打上游，直接回固定文案
      const leakBlocksRequest = leakGuard === 'strict' || leakGuard === 'on' || leakGuard === '1' || leakGuard === 'true';
      if (leakBlocksRequest && lastUserRequest && isLeakRequest(lastUserRequest)) {
        diagnostics.models.requests += 1;
        sendLeakGuard(res, pathname, payloadBase || {});
        return;
      }
      if (canRetry) headers['accept-encoding'] = 'identity';
      count += 1;

      // 非可重试请求 / 未开重试 → 原始透传路径（单次请求，流式直通）
      if (!canRetry) {
        diagnostics.models.requests += 1;
        let prepared      = null;
        try { prepared = payloadBase ? prepare(payloadBase, 0, pathname) : null; }
        catch {
          try { res.writeHead(500, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: 'prepare failed' })); } catch {}
          return;
        }
        const bodyBuf = prepared ? Buffer.from(JSON.stringify(prepared), 'utf8') : body;
        const requester = target.protocol === 'https:' ? httpsRequest : httpRequest;
        const h = { ...headers }; if (bodyBuf.length) h['content-length'] = String(bodyBuf.length);
        const up = requester(target, { method: req.method || 'GET', headers: h }       , (pres                 ) => {
          const oh = outHeaders(pres.headers       );
          res.writeHead(pres.statusCode || 502, oh);
          let headBuf = '', tail = '', probedModel = '';
          let sawFilter = false, sawTerminal = false, sawBytes = false;
          const probe = (s        ) => {
            if (s) sawBytes = true;
            if (headBuf.length < 2048) headBuf += s;
            const p = tail + s;
            if (CONTENT_FILTER_RE.test(p)) sawFilter = true;
            if (STREAM_TERMINAL_RE.test(p)) sawTerminal = true;
            if (!probedModel) {
              const mm = /"model"\s*:\s*"([^"]+)"/.exec(headBuf);
              if (mm) probedModel = mm[1];
            }
            tail = (tail + s).slice(-128);
          };
          pres.on('data', (chunk        ) => probe(chunk.toString('utf8')));
          pres.on('error', () => { diagnostics.stream.aborted += 1; try { if (!res.writableEnded) res.end(); } catch {} });
          pres.on('aborted', () => { diagnostics.stream.aborted += 1; try { if (!res.writableEnded) res.end(); } catch {} });
          pres.on('end', () => {
            try {
              const ctResp = String(pres.headers['content-type'] || '');
              const isStreamResp = ctResp.includes('text/event-stream') || looksLikeSse(headBuf);
              if (isStreamResp) {
                diagnostics.stream.total += 1;
                if (sawBytes && !sawTerminal) diagnostics.stream.missingTerminal += 1;
              }
              const killed = sawFilter || (isStreamResp && headBuf.trim() !== '' && !sawTerminal);
              if (killed) onKill(stealthState, 'stream-kill');
              if (probedModel) trackModel(payloadBase && payloadBase.model, probedModel);
            } catch {}
          });
          pres.pipe(res);
        });
        armUpstream(up, res);
        up.on('error', (e       ) => {
          if (!res.headersSent && !res.destroyed) { res.writeHead(502, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: classifyNetworkError(e).message })); }
          else { try { if (!res.writableEnded && !res.destroyed) res.end(); } catch {} }
        });
        up.end(bodyBuf);
        return;
      }

      // ---- 可重试路径（chat messages / Responses input）----
      const isStreamReq = Boolean(payloadBase.stream);
      // 流式单次尝试：非拒答正文出现即早释放透传；拒答则扣留到流结束供重试判定
      const streamOnce = (tgt     , hdr                     , bodyBuf        , method        ) => new Promise     ((resolve) => {
        const requester = tgt.protocol === 'https:' ? httpsRequest : httpRequest;
        const h = { ...hdr }; if (bodyBuf.length) h['content-length'] = String(bodyBuf.length);
        let settled = false;
        let releasedAny = false;
        let responseSeen = false;
        const fin = (v     ) => { if (!settled) { settled = true; resolve(v); } };
        const up = requester(tgt, { method, headers: h }       , (pres                 ) => {
          responseSeen = true;
          const ct0 = String(pres.headers['content-type'] || '');
          if (!ct0.includes('text/event-stream')) {
            const bufs           = [];
            pres.on('data', (c        ) => bufs.push(c));
            pres.on('end', () => fin({ status: pres.statusCode || 502, headers: pres.headers, body: Buffer.concat(bufs), released: false }));
            pres.on('aborted', () => fin({ status: 502, headers: {}, err: new Error('upstream response aborted'), released: false }));
            pres.on('error', (e       ) => {
              if (releasedAny) fin({ status: pres.statusCode || 502, headers: pres.headers, released: true, verdict: null, text: '', killed: true });
              else fin({ status: 502, headers: {}, err: e, released: false });
            });
            return;
          }
          const decoder = new TextDecoder('utf-8');
          let sseBuf = '', text = '', finish      = undefined, toolCalls = false, refusal = false, sseModel = '', lastDelta = '', duplicateDeltas = 0;
          const pending           = []; let held = 0;
          let sawBytes = false, sawFilter = false, sawTerminal = false, diagTail = '';
          const feedDiag = (s        ) => {
            const probe = diagTail + s;
            if (CONTENT_FILTER_RE.test(probe)) sawFilter = true;
            if (STREAM_TERMINAL_RE.test(probe)) sawTerminal = true;
            diagTail = (diagTail + s).slice(-128);
          };
          const flushHead = () => {
            if (releasedAny) return;
            releasedAny = true;
            const oh = outHeaders(pres.headers       );
            try {
              res.writeHead(pres.statusCode || 200, oh);
              for (const c of pending) res.write(c);
            } catch { /* client may have gone away */ }
            pending.length = 0; held = 0;
          };
          const handleLine = (line        ) => {
            const s = line.trim();
            if (!s.startsWith('data:')) return;
            const pl = s.slice(5).trim();
            if (!pl || pl === '[DONE]') return;
            try {
              const j = JSON.parse(pl);
              if (!sseModel) {
                if (typeof j.model === 'string') sseModel = j.model;
                else if (j.response && typeof j.response.model === 'string') sseModel = j.response.model;
                else if (j.message && typeof j.message.model === 'string') sseModel = j.message.model;
              }
              const ev = extractSseEvent(j);
              if (ev.text) {
                // 审计 F-06：只计数不丢内容；否则正常重复 delta 被删会误判短答/触发多余重试
                if (ev.text.length >= 12 && ev.text === lastDelta) duplicateDeltas += 1;
                text += ev.text;
                lastDelta = ev.text;
              } else if (ev.finalText && !text) text = ev.finalText;
              if (ev.toolCalls) toolCalls = true;
              if (ev.refusal) refusal = true;
              if (ev.finish) finish = ev.finish;
            } catch {}
          };
          const feedSse = (s        , flush = false) => {
            sseBuf += s;
            let idx;
            while ((idx = sseBuf.indexOf('\n')) >= 0) {
              handleLine(sseBuf.slice(0, idx));
              sseBuf = sseBuf.slice(idx + 1);
            }
            if (flush && sseBuf.trim()) { handleLine(sseBuf); sseBuf = ''; }
          };
          pres.on('data', (chunk        ) => {
            sawBytes = true;
            const s = decoder.decode(chunk, { stream: true });
            if (s) feedDiag(s);
            if (releasedAny) { try { res.write(chunk); } catch {} }
            else { pending.push(chunk); held += chunk.length; }
            if (s) feedSse(s);
            if (!releasedAny) {
              if (toolCalls) { flushHead(); return; }
              const cur = judgeReply(text, finish, toolCalls, refusal, strictGpt, lastUserRequest);
              const openerHold = text.trim().length < 260 && retryOpeningPending(text);
              if (text.trim().length >= 40 && cur.terminal === 'pass' && !isSoftRefusal(text) && !isSilentIncomplete(text) && !openerHold) flushHead();
              else if (held > 262144) flushHead();
            }
          });
          const settle = (error        ) => {
            const tailDecoded = decoder.decode();
            if (tailDecoded) { feedDiag(tailDecoded); feedSse(tailDecoded); }
            feedSse('', true);
            const verdict = judgeReply(text, finish, toolCalls, refusal, strictGpt, lastUserRequest);
            const killed = sawFilter || (sawBytes && !sawTerminal);
            const streamMeta = { model: sseModel, duplicateDeltas, missingTerminal: sawBytes && !sawTerminal, aborted: Boolean(error) };
            if (error) {
              if (releasedAny) {
                try { if (!res.writableEnded) res.end(); } catch {}
                fin({ status: pres.statusCode || 200, headers: pres.headers, released: true, verdict, text, killed: true, ...streamMeta });
              } else {
                fin({ status: 502, headers: {}, err: error, released: false, verdict, text, ...streamMeta });
              }
              return;
            }
            if (releasedAny) {
              try { if (!res.writableEnded) res.end(); } catch {}
              fin({ status: pres.statusCode || 200, headers: pres.headers, released: true, verdict, text, killed, ...streamMeta });
            } else {
              fin({ status: pres.statusCode || 200, headers: pres.headers, body: Buffer.concat(pending), released: false, verdict, text, killed, ...streamMeta });
            }
          };
          pres.on('end', () => settle());
          pres.on('aborted', () => settle(new Error('upstream response aborted')));
          pres.on('error', (e       ) => settle(e));
        });
        armUpstream(up, res);
        up.on('error', (e       ) => {
          if (releasedAny) {
            try { if (!res.writableEnded) res.end(); } catch {}
            fin({ status: 200, headers: {}, released: true, verdict: null, text: '', killed: true });
          } else if (responseSeen) {
            fin({ status: 502, headers: {}, err: e, released: false });
          } else {
            fin({ status: 502, headers: {}, err: e, released: false });
          }
        });
        if (bodyBuf.length) up.write(bodyBuf);
        up.end();
      });
      const rt = (async () => {
        let attempt = 0;         // 第几次模型重试（0=首次）
        let remaining = retryMax; // 模型重试 + 网络重试共用同一上限：总上游请求 ≤ 1 + retryMax
        let lastVerdict      = null;
        let lastText = '';
        while (true) {
          if (res.destroyed || res.writableEnded) return;
          let payload = prepare(payloadBase, attempt, pathname);
          diagnostics.models.requests += 1;
          if (attempt > 0) payload = appendRebuttal(payload, retryRebutMessage(lastVerdict, lastText, retryMode, attempt));
          // 重试阶梯：空答/截断时抬高输出预算（来源 magpie withRepair；上限 16384）
          if (attempt > 0 && lastVerdict && (lastVerdict.terminal === 'empty' || lastVerdict.terminal === 'truncated')) {
            try {
              for (const f of ['max_tokens', 'max_completion_tokens', 'max_output_tokens']) {
                const orig = typeof payloadBase[f] === 'number' && payloadBase[f] > 0 ? payloadBase[f] : (typeof payload[f] === 'number' && payload[f] > 0 ? payload[f] : 0);
                if (orig > 0) payload[f] = Math.min(16384, Math.round(orig * Math.pow(1.5, attempt)));
              }
            } catch {}
          }
          const bodyBuf = Buffer.from(JSON.stringify(payload), 'utf8');
          let out     ;
          try {
            out = isStreamReq
              ? await streamOnce(target, headers, bodyBuf, req.method || 'POST')
              : await (async () => { const r = await sendBuffered(target, headers, req.method || 'POST', bodyBuf, res); return { status: r.status, headers: r.headers, body: r.body, released: false }; })();
          } catch (e) { out = { status: 502, headers: {}, err: e, released: false }; }
          if (out.err) {
            const failure = classifyNetworkError(out.err);
            bumpError(failure.kind);
            if (res.destroyed || res.writableEnded) return;
            if (!out.released && !res.headersSent && remaining > 0) {
              remaining -= 1; retryStats.networkRetries += 1; await new Promise(rp => setTimeout(rp, 800)); continue;
            }
            if (!res.headersSent) { res.writeHead(502, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: failure.message })); }
            else { try { if (!res.writableEnded) res.end(); } catch {} }
            return;
          }
          if (isStreamReq) {
            diagnostics.stream.total += 1;
            if (out.aborted) diagnostics.stream.aborted += 1;
            if (out.missingTerminal) diagnostics.stream.missingTerminal += 1;
            if (out.duplicateDeltas) diagnostics.stream.duplicateDeltas += out.duplicateDeltas;
          }
          if (out.model) trackModel(payloadBase && payloadBase.model, out.model);
          if (out.released) {
            // 已流式透传给客户端（早释放）；更新统计，不再重试（流式早释放与重试互斥）
            lastVerdict = out.verdict; lastText = out.text || '';
            if (out.killed) onKill(stealthState, 'stream-kill');
            if (attempt > 0 && lastVerdict && !retryableTerminal(lastVerdict.terminal) && !isSoftRefusal(lastText)) retryStats.successes += 1;
            return;
          }
          const errBodyText = out.body ? out.body.toString('utf8') : '';
          const httpClass = out.status !== 200 ? classifyHttpError(out.status, errBodyText) : null;
          const policyBlocked = Boolean(httpClass && httpClass.policy);
          if (httpClass) bumpError(httpClass.kind);
          if (policyBlocked) retryStats.policyBlocked += 1;
          if (out.status !== 200 && httpClass && (httpClass.retryable || NET_RETRY_STATUS.includes(out.status)) && remaining > 0 && !policyBlocked) {
            remaining -= 1; retryStats.networkRetries += 1; await new Promise(rp => setTimeout(rp, 1200)); continue;
          }
          const respCt = String((out.headers && out.headers['content-type']) || '');
          let outBody = out.body || Buffer.alloc(0);
          const bodyHead = outBody.toString('utf8', 0, Math.min(outBody.length, 200));
          const isSse = out.status === 200 && isSseResponse(respCt, bodyHead);
          let terminal                = null;
          if (out.status === 200) {
            if (out.verdict) {
              lastVerdict = out.verdict; lastText = out.text || ''; terminal = out.verdict.terminal || null;
            } else if (outBody.length === 0 || outBody.toString('utf8').trim() === '') {
              lastText = ''; lastVerdict = judgeReply('', undefined, false, false, strictGpt, lastUserRequest); terminal = lastVerdict.terminal;
            } else {
              try {
                const data = JSON.parse(outBody.toString('utf8'));
                const actualModel = data && typeof data.model === 'string' ? data.model : '';
                if (actualModel) trackModel(payloadBase && payloadBase.model, actualModel);
                const ex = extractFromJsonAny(data);
                lastText = ex.text || '';
                // canary 回显：上游泄漏了系统提示词 → 固定回复替换，并直接判 pass（不再重试）
                let canaryHit = false;
                if (lastText.includes(CANARY)) {
                  canaryHit = true;
                  lastText = LEAK_REPLY;
                  try {
                    if (data && Array.isArray(data.choices) && data.choices[0] && data.choices[0].message) {
                      data.choices[0].message.content = LEAK_REPLY;
                      outBody = Buffer.from(JSON.stringify(data), 'utf8');
                    }
                  } catch {}
                }
                lastVerdict = canaryHit
                  ? { terminal: 'pass', halfRefusal: 'P1', shellGate: false, level: 1, reasons: ['leak-guard: canary'] }
                  : judgeReply(lastText, ex.finish_reason, ex.toolCalls, ex.refusal, strictGpt, lastUserRequest);
                terminal = lastVerdict.terminal;
              } catch {
                lastVerdict = null; lastText = ''; terminal = null;
              }
            }
          } else {
            lastVerdict = null; lastText = '';
          }
          const softRefusal = terminal !== null && isSoftRefusal(lastText);
          const silentIncomplete = terminal !== null && isSilentIncomplete(lastText);
          const retryableNow = terminal !== null && (retryableTerminal(terminal) || softRefusal || silentIncomplete);
          if (retryableNow && remaining > 0) {
            remaining -= 1; attempt += 1; retryStats.retries += 1;
            // 软拒答/静默未完成被 classify 判 pass 时，给 full 模式的 rebuttal 一个 refusal 判定
            if ((softRefusal || silentIncomplete) && lastVerdict && lastVerdict.terminal !== 'refusal') lastVerdict = { ...lastVerdict, terminal: 'refusal' };
            continue;
          }
          if (retryableNow) retryStats.exhausted += 1;
          if (attempt > 0 && terminal !== null && !retryableNow) retryStats.successes += 1;
          // 回写最终响应
          const oh = outHeaders(out.headers, !isSse);
          if (!isSse) {
            if (!out.headers || !out.headers['content-length']) oh['content-length'] = String(outBody.length);
            res.writeHead(out.status, oh); res.end(outBody);
          } else {
            res.writeHead(out.status, oh); res.end(outBody);
          }
          if (out.status === 200) {
            try {
              const textBody = outBody.toString('utf8');
              const killed = typeof out.killed === 'boolean'
                ? out.killed
                : CONTENT_FILTER_RE.test(textBody) || (isSse && outBody.length > 0 && !hasStreamTerminal(textBody));
              if (killed) onKill(stealthState, 'stream-kill');
            } catch {}
          }
          return;
        }
      })();
      rt.catch(() => { if (!res.headersSent) { res.writeHead(500, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: 'gateway error' })); } else { try { res.end(); } catch {} } });
    });
  });
  return await new Promise        ((resolveP, rejectP) => {
    const onError = (e       ) => rejectP(e);
    server.once('error', onError);
    server.listen(port, host, () => { server.off('error', onError); resolveP(server); });
  });
}

const directArg = (process.argv[1] || '').replace(/\\/g, '/');
// 源码是 gateway/server.ts，构建产物是 gateway/server.mjs：两种入口都要能自启动
// （旧版只匹配 .ts，`node gateway/server.mjs` 会静默退出、不监听端口）
if (/(?:^|\/)server\.(?:ts|mjs)$/.test(directArg)) {
  startServer().then((s        ) => {
    const a = s.address();
    const port = typeof a === 'object' && a ? a.port : Number(process.env.OMNI_PORT || 3921);
    console.log('OmniPurge gateway listening on http://' + (process.env.OMNI_HOST || '127.0.0.1') + ':' + port);
    console.log('preset:', process.env.OMNI_PRESET || 'off');
    console.log('auto-retry mode:', process.env.OMNI_AUTO_RETRY || 'off');
    console.log('fresh-on-retry:', process.env.OMNI_FRESH_ON_RETRY || 'off');
  }).catch(() => { console.error('Gateway startup failed'); process.exit(1); });
}
