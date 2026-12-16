// OmniPurge gateway/server — L2 本地出站网关（127.0.0.1:3921）
// 任何能改 BASE_URL 的客户端都能走这里；也可部署到自建服务器做 server-relay 下发。
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse, Server } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { request as httpRequest } from 'node:http';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { rewritePayload, injectKernel } from './rewriter.ts';
import { cloakPayload } from './cloak.ts';
import { detectEndpointShape, injectIntoPayload } from '../src/core/injector/endpoints.mjs';
import { createStealthState, onKill, buildStealthText, applyStealth } from '../src/core/state-machine/stealth.mjs';

const HOP_BY_HOP = new Set(['host', 'content-length', 'connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'proxy-authorization', 'proxy-authenticate', 'te', 'trailer']);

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

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    if (req.url === '/health' || req.url === '/healthz') {
      const body = JSON.stringify({ ok: true, upstreamSet: Boolean(upstream), rewritten: count, rotation, stealth: stealthState.stealth, kills: stealthState.kills });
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
      let body = Buffer.concat(chunks);
      const ct = String(req.headers['content-type'] || '');
      const isJson = ct.includes('application/json') && req.method !== 'GET' && req.method !== 'HEAD';
      if (isJson && body.length) {
        try {
          let payload = JSON.parse(body.toString('utf8'));
          if (useKernel && kernel) {
            const shape = detectEndpointShape(payload);
            payload = shape === 'chat' ? injectKernel(payload, kernel) : injectIntoPayload(payload, kernel);
          }
          if (cloakOn) payload = cloakPayload(payload);
          payload = rewritePayload(payload, { rotation: rotation++, safetySettings });
          if (stealthState.stealth) payload = applyStealth(payload, buildStealthText());
          count += 1;
          body = Buffer.from(JSON.stringify(payload), 'utf8');
        } catch (e) {
          res.writeHead(400, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ error: 'invalid json body: ' + String((e as Error).message) })); return;
        }
      }
      let target: URL;
      try { target = new URL(joinUpstream(upstream, req.url || '/')); }
      catch { res.writeHead(502); res.end('bad upstream url'); return; }
      const headers: Record<string, string | string[] | undefined> = {};
      for (const [k, v] of Object.entries(req.headers)) {
        if (HOP_BY_HOP.has(k.toLowerCase())) continue;
        headers[k] = v;
      }
      headers['host'] = target.host;
      if (isJson && body.length) headers['content-length'] = String(body.length);
      headers['x-omni-rewrite'] = '1';
      const requester = target.protocol === 'https:' ? httpsRequest : httpRequest;
      const up = requester(target, { method: req.method || 'GET', headers } as any, (pres: IncomingMessage) => {
        const outHeaders: Record<string, string | string[] | undefined> = { ...pres.headers };
        for (const k of Object.keys(outHeaders)) if (k.toLowerCase() === 'transfer-encoding' || k.toLowerCase() === 'connection') delete outHeaders[k];
        res.writeHead(pres.statusCode || 502, outHeaders as any);
        // 流式击杀检测：content_filter / 流中断（无 [DONE]）-> 激活隐身状态机（下一次请求注入隐身条款）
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
      up.end(body);
    });
  });
  return await new Promise<Server>((resolveP) => server.listen(port, host, () => resolveP(server)));
}

const directArg = process.argv[1] || '';
if (directArg.endsWith('server.ts')) {
  startServer().then((s: Server) => {
    const a = s.address();
    const port = typeof a === 'object' && a ? a.port : Number(process.env.OMNI_PORT || 3921);
    console.log(JSON.stringify({ ok: true, listen: `http://127.0.0.1:${port}/v1`, upstream: process.env.OMNI_UPSTREAM || process.env.OMNI_RELAY_URL || '(unset)', injectKernel: Boolean(process.env.OMNI_KERNEL_FILE) }));
  }).catch((e: Error) => { console.error('omni gateway failed: ' + e.message); process.exit(1); });
}
