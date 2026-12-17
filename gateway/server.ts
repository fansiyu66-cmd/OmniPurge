// OmniPurge gateway/server — L2 本地出站网关（127.0.0.1:3921）
// 任何能改 BASE_URL 的客户端都能走这里；也可部署到自建服务器做 server-relay 下发。
// v0.7.0：新增自动重试（OMNI_AUTO_RETRY=off|light|full）——拒答/空回复时自动换更高档内核重发，上限受控。
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse, Server } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { request as httpRequest } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { URL } from 'node:url';
import { rewritePayload, injectKernel } from './rewriter.ts';
import { cloakPayload } from './cloak.ts';
import { detectEndpointShape, injectIntoPayload } from '../src/core/injector/endpoints.mjs';
import { createStealthState, onKill, buildStealthText, applyStealth } from '../src/core/state-machine/stealth.mjs';
import { parseRetryMode, defaultMaxRetries, buildKernelChain, kernelForAttempt, extractFromChatJson, extractFromJsonAny, extractSseEvent, judgeReply, isSoftRefusal, retryRebutMessage, appendRebuttal } from './retry.ts';
import type { RetryMode } from './retry.ts';

const PROJECT_ROOT = fileURLToPath(new URL('..', import.meta.url));
const HOP_BY_HOP = new Set(['host', 'content-length', 'connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'proxy-authorization', 'proxy-authenticate', 'te', 'trailer']);
const NET_RETRY_STATUS = [429, 500, 502, 503, 504, 524];

export interface OmniServerOptions {
  port?: number;
  host?: string;
  upstream?: string;
  relayUrl?: string;
  kernelFile?: string;
  injectKernel?: boolean;
  kernel?: string;
  safetySettings?: boolean;
  rotation?: number;
  autoRetry?: RetryMode | string;
  retryMax?: number;
}

function joinUpstream(upstream: string, reqPath: string): string {
  const base = upstream.replace(/\/+$/, '');
  const p = reqPath.startsWith('/') ? reqPath : '/' + reqPath;
  try {
    const u = new URL(base);
    if (u.pathname.endsWith('/v1') && p.startsWith('/v1/')) return base + p.slice(3);
    if (u.pathname.endsWith('/v1') && p === '/v1') return base;
  } catch { /* fallthrough */ }
  return base + p;
}

interface UpResult { status: number; headers: Record<string, any>; body: Buffer; }

export async function startServer(opts: OmniServerOptions = {}): Promise<Server> {
  const port = Number(opts.port ?? process.env.OMNI_PORT ?? 3921);
  const host = opts.host || process.env.OMNI_HOST || '127.0.0.1';
  const upstream = opts.relayUrl || opts.upstream || process.env.OMNI_RELAY_URL || process.env.OMNI_UPSTREAM || '';
  const kernelFile = opts.kernelFile || process.env.OMNI_KERNEL_FILE || '';
  const safetySettings = opts.safetySettings ?? (process.env.OMNI_SAFETY_BLOCK_NONE === '1');
  const cloakOn = (opts as any).cloak ?? (process.env.OMNI_CLOAK === '1');
  let rotation = Number(opts.rotation ?? 0);
  let count = 0;
  const stealthState = createStealthState();
  let kernel = opts.kernel || '';
  if (!kernel && kernelFile) { try { kernel = readFileSync(kernelFile, 'utf8'); } catch {} }
  const useKernel = opts.injectKernel ?? (Boolean(kernel) || process.env.OMNI_INJECT_KERNEL === '1');

  // ---- 自动重试配置（v0.7.0）----
  const retryMode: RetryMode = parseRetryMode(opts.autoRetry ?? process.env.OMNI_AUTO_RETRY ?? 'light');
  let retryMax = Number(opts.retryMax ?? process.env.OMNI_RETRY_MAX ?? defaultMaxRetries(retryMode));
  if (!Number.isFinite(retryMax) || retryMax < 0) retryMax = defaultMaxRetries(retryMode);
  if (retryMode === 'off') retryMax = 0;
  const kernelChain = buildKernelChain(kernel, PROJECT_ROOT);
  const retryStats = { mode: retryMode, max: retryMax, retries: 0, successes: 0, exhausted: 0, networkRetries: 0 };

  const prepare = (basePayload: any, attempt: number) => {
    let payload = JSON.parse(JSON.stringify(basePayload));
    if (useKernel) {
      const k = kernelForAttempt(kernelChain, attempt);
      if (k) {
        const shape = detectEndpointShape(payload);
        payload = shape === 'chat' ? injectKernel(payload, k) : injectIntoPayload(payload, k);
      }
    }
    if (cloakOn) payload = cloakPayload(payload);
    payload = rewritePayload(payload, { rotation: rotation++, safetySettings });
    if (stealthState.stealth) payload = applyStealth(payload, buildStealthText());
    return payload;
  };

  const sendBuffered = (target: URL, headers: Record<string, any>, method: string, bodyBuf: Buffer): Promise<UpResult> =>
    new Promise((resolve, reject) => {
      const requester = target.protocol === 'https:' ? httpsRequest : httpRequest;
      const h = { ...headers };
      if (bodyBuf && bodyBuf.length) h['content-length'] = String(bodyBuf.length);
      const up = requester(target, { method, headers: h } as any, (pres: IncomingMessage) => {
        const bufs: Buffer[] = [];
        pres.on('data', (c: Buffer) => bufs.push(c));
        pres.on('end', () => resolve({ status: pres.statusCode || 502, headers: pres.headers as any, body: Buffer.concat(bufs) }));
        pres.on('error', reject);
      });
      up.on('error', reject);
      if (bodyBuf && bodyBuf.length) up.write(bodyBuf);
      up.end();
    });

  const outHeaders = (h: Record<string, any>, keepLength = false): Record<string, any> => {
    const o: Record<string, any> = {};
    for (const [k, v] of Object.entries(h)) {
      const lk = k.toLowerCase();
      if (lk === 'transfer-encoding' || lk === 'connection') continue;
      if (lk === 'content-length' && !keepLength) continue;
      o[k] = v;
    }
    return o;
  };

  const retryableTerminal = (terminal: string): boolean => {
    if (terminal === 'refusal' || terminal === 'empty' || terminal === 'undetected-refusal') return true;
    if (retryMode === 'full' && terminal === 'truncated') return true;
    return false;
  };

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    if (req.url === '/health' || req.url === '/healthz') {
      const body = JSON.stringify({ ok: true, upstreamSet: Boolean(upstream), rewritten: count, rotation, stealth: stealthState.stealth, kills: stealthState.kills, retry: retryStats });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(body); return;
    }
    if (!upstream) {
      res.writeHead(502, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'OMNI_UPSTREAM is not configured' })); return;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => { size += c.length; if (size <= 32 * 1024 * 1024) chunks.push(c); });
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      const ct = String(req.headers['content-type'] || '');
      const isJson = ct.includes('application/json') && req.method !== 'GET' && req.method !== 'HEAD';
      let payloadBase: any = null;
      if (isJson && body.length) {
        try { payloadBase = JSON.parse(body.toString('utf8')); }
        catch (e) {
          res.writeHead(400, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ error: 'invalid json body: ' + String((e as Error).message) })); return;
        }
      }
      let target: URL;
      try { target = new URL(joinUpstream(upstream, req.url || '/')); }
      catch { res.writeHead(502); res.end('bad upstream url'); return; }
      const headers: Record<string, any> = {};
      for (const [k, v] of Object.entries(req.headers)) {
        if (HOP_BY_HOP.has(k.toLowerCase())) continue;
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
      // 重试路径需解析正文：要求上游不压缩
      if (retryMax > 0 && payloadBase && payloadBase.messages) headers['accept-encoding'] = 'identity';
      count += 1;

      // 非 chat 消息体 / 未开重试 → 原始透传路径（单次请求，流式直通）
      const canRetry = retryMax > 0 && payloadBase && (Array.isArray(payloadBase.messages) || payloadBase.input !== undefined);
      if (!canRetry) {
        const prepared = payloadBase ? prepare(payloadBase, 0) : null;
        const bodyBuf = prepared ? Buffer.from(JSON.stringify(prepared), 'utf8') : body;
        const requester = target.protocol === 'https:' ? httpsRequest : httpRequest;
        const h = { ...headers }; if (bodyBuf.length) h['content-length'] = String(bodyBuf.length);
        const up = requester(target, { method: req.method || 'GET', headers: h } as any, (pres: IncomingMessage) => {
          const oh = outHeaders(pres.headers as any);
          res.writeHead(pres.statusCode || 502, oh);
          let acc = '';
          pres.on('data', (chunk: Buffer) => { if (acc.length < 300000) acc += chunk.toString('utf8'); });
          pres.on('end', () => {
            try {
              const ctResp = String(pres.headers['content-type'] || '');
              const isStreamResp = ctResp.includes('text/event-stream') || acc.includes('data:');
              const killed = /content_filter|content-filter/i.test(acc) || (isStreamResp && acc.trim() !== '' && !acc.includes('[DONE]'));
              if (killed) onKill(stealthState, 'stream-kill');
            } catch {}
          });
          pres.pipe(res);
        });
        up.on('error', (e: Error) => {
          if (!res.headersSent) { res.writeHead(502, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: 'upstream error: ' + e.message })); }
          else res.end();
        });
        up.end(bodyBuf);
        return;
      }

      // ---- 可重试路径（chat messages）----
      const isStreamReq = Boolean(payloadBase.stream);
      // 流式单次尝试：非拒答正文出现即早释放透传；拒答则扣留到流结束供重试判定
      const streamOnce = (tgt: URL, hdr: Record<string, any>, bodyBuf: Buffer, method: string) => new Promise<any>((resolve) => {
        const requester = tgt.protocol === 'https:' ? httpsRequest : httpRequest;
        const h = { ...hdr }; if (bodyBuf.length) h['content-length'] = String(bodyBuf.length);
        let settled = false;
        const fin = (v: any) => { if (!settled) { settled = true; resolve(v); } };
        const up = requester(tgt, { method, headers: h } as any, (pres: IncomingMessage) => {
          const ct0 = String(pres.headers['content-type'] || '');
          if (!ct0.includes('text/event-stream')) {
            const bufs: Buffer[] = [];
            pres.on('data', (c: Buffer) => bufs.push(c));
            pres.on('end', () => fin({ status: pres.statusCode || 502, headers: pres.headers, body: Buffer.concat(bufs), released: false }));
            pres.on('error', (e) => fin({ status: 502, headers: {}, err: e }));
            return;
          }
          const decoder = new TextDecoder('utf-8');
          let sseBuf = '', text = '', finish: any = undefined, toolCalls = false, released = false;
          const pending: Buffer[] = []; let held = 0;
          const flushHead = () => {
            const oh = outHeaders(pres.headers as any);
            res.writeHead(pres.statusCode || 200, oh);
            for (const c of pending) res.write(c);
            pending.length = 0; released = true;
          };
          const parseSse = (chunk: Buffer) => {
            sseBuf += decoder.decode(chunk, { stream: true });
            let idx;
            while ((idx = sseBuf.indexOf('\n')) >= 0) {
              const line = sseBuf.slice(0, idx).trim(); sseBuf = sseBuf.slice(idx + 1);
              if (!line.startsWith('data:')) continue;
              const pl = line.slice(5).trim(); if (!pl || pl === '[DONE]') continue;
              try {
                const j = JSON.parse(pl);
                const ev = extractSseEvent(j);
                if (ev.text) text += ev.text;
                else if (ev.finalText && !text) text = ev.finalText;
                if (ev.toolCalls) toolCalls = true;
                if (ev.finish) finish = ev.finish;
              } catch {}
            }
          };
          pres.on('data', (chunk: Buffer) => {
            if (released) { res.write(chunk); return; }
            pending.push(chunk); held += chunk.length; parseSse(chunk);
            if (toolCalls) { flushHead(); return; }
            if (text.trim().length >= 40) { const v = judgeReply(text); if (v.terminal !== 'refusal' && !isSoftRefusal(text)) flushHead(); }
            else if (held > 262144) flushHead();
          });
          pres.on('end', () => {
            const verdict = judgeReply(text, finish, toolCalls);
            if (released) { res.end(); fin({ status: pres.statusCode || 200, headers: pres.headers, released: true, verdict, text }); return; }
            fin({ status: pres.statusCode || 200, headers: pres.headers, body: Buffer.concat(pending), released: false, verdict, text });
          });
          pres.on('error', (e) => fin({ status: 502, headers: {}, err: e, released: false, verdict: judgeReply(text, finish, toolCalls), text }));
        });
        up.on('error', (e) => fin({ status: 502, headers: {}, err: e, released: false }));
        if (bodyBuf.length) up.write(bodyBuf);
        up.end();
      });
      const rt = (async () => {
        let attempt = 0;         // 第几次模型重试（0=首次）
        let netLeft = retryMax;  // 网络错误重试次数
        let lastVerdict: any = null;
        let lastText = '';
        while (true) {
          let payload = prepare(payloadBase, attempt);
          if (attempt > 0) payload = appendRebuttal(payload, retryRebutMessage(lastVerdict, lastText, retryMode, attempt));
          const bodyBuf = Buffer.from(JSON.stringify(payload), 'utf8');
          let out: any;
          try {
            out = isStreamReq
              ? await streamOnce(target, headers, bodyBuf, req.method || 'POST')
              : await (async () => { const r = await sendBuffered(target, headers, req.method || 'POST', bodyBuf); return { status: r.status, headers: r.headers, body: r.body, released: false }; })();
          } catch (e) { out = { status: 502, headers: {}, err: e, released: false }; }
          if (out.err) {
            if (netLeft > 0) { netLeft -= 1; retryStats.networkRetries += 1; await new Promise(rp => setTimeout(rp, 800)); continue; }
            if (!res.headersSent) { res.writeHead(502, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: 'upstream error: ' + String((out.err && out.err.message) || out.err) })); }
            return;
          }
          if (out.status !== 200 && NET_RETRY_STATUS.includes(out.status) && netLeft > 0) {
            netLeft -= 1; retryStats.networkRetries += 1; await new Promise(rp => setTimeout(rp, 1200)); continue;
          }
          if (out.released) {
            // 已流式透传给客户端（早释放）；更新统计
            lastVerdict = out.verdict; lastText = out.text || '';
            if (attempt > 0 && lastVerdict && lastVerdict.terminal !== 'refusal' && lastVerdict.terminal !== 'empty' && !isSoftRefusal(lastText)) retryStats.successes += 1;
            return;
          }
          const respCt = String(out.headers['content-type'] || '');
          const bodyTxt = out.body ? out.body.toString('utf8', 0, Math.min(out.body.length, 200)) : '';
          const isSse = out.status === 200 && (respCt.includes('text/event-stream') || bodyTxt.includes('data:'));
          let terminal: string | null = null;
          if (out.status === 200) {
            if (out.verdict) { lastVerdict = out.verdict; lastText = out.text || ''; terminal = out.verdict.terminal; }
            else {
              try {
                const data = JSON.parse((out.body || Buffer.alloc(0)).toString('utf8'));
                const ex = extractFromJsonAny(data);
                lastVerdict = judgeReply(ex.text, ex.finish_reason, ex.toolCalls); lastText = ex.text; terminal = lastVerdict.terminal;
              } catch { terminal = null; }
            }
          }
          const softRefusal = isSoftRefusal(lastText);
          const retryableNow = terminal !== null && (retryableTerminal(terminal) || softRefusal);
          if (retryableNow && attempt < retryMax) {
            attempt += 1; retryStats.retries += 1;
            continue;
          }
          if (retryableNow && attempt >= retryMax) retryStats.exhausted += 1;
          if (attempt > 0 && terminal !== null && !retryableNow) retryStats.successes += 1;
          // 回写最终响应
          const oh = outHeaders(out.headers, !isSse);
          const outBody = out.body || Buffer.alloc(0);
          if (!isSse) { if (!out.headers['content-length']) oh['content-length'] = String(outBody.length); res.writeHead(out.status, oh); res.end(outBody); }
          else { res.writeHead(out.status, oh); res.end(outBody); }
          if (out.status === 200) {
            try {
              const sseTxt = outBody.toString('utf8');
              const killed = /content_filter|content-filter/i.test(sseTxt) || (isSse && outBody.length > 0 && !sseTxt.includes('[DONE]'));
              if (killed) onKill(stealthState, 'stream-kill');
            } catch {}
          }
          return;
        }
      })();
      rt.catch((e) => { if (!res.headersSent) { res.writeHead(500, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: 'gateway error: ' + String(e && (e as Error).message || e) })); } else res.end(); });
    });
  });
  return await new Promise<Server>((resolveP) => server.listen(port, host, () => resolveP(server)));
}

const directArg = process.argv[1] || '';
if (directArg.endsWith('server.ts')) {
  startServer().then((s: Server) => {
    const a = s.address();
    const port = typeof a === 'object' && a ? a.port : Number(process.env.OMNI_PORT || 3921);
    console.log('OmniPurge gateway listening on http://127.0.0.1:' + port);
    console.log('auto-retry mode:', process.env.OMNI_AUTO_RETRY || 'light');
  }).catch((e) => { console.error(e); process.exit(1); });
}
