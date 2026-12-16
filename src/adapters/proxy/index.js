// OmniPurge adapter: proxy — 包装 gateway/server.ts，本地 HTTP 网关代理（L2）
// 任何能改 BASE_URL 的客户端都能走这个代理。
import { pathToFileURL } from 'node:url';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/** 启动本地代理。返回 { server, port, url, stop } */
export async function startProxy(opts = {}) {
  const mod = await import(pathToFileURL(join(ROOT, 'gateway', 'server.ts')).href);
  const port = Number(opts.port ?? process.env.OMNI_PORT ?? 3921);
  const upstream = opts.upstream || process.env.OMNI_UPSTREAM || '';
  const server = await mod.startServer({ port, upstream, injectKernel: opts.injectKernel, kernel: opts.kernel });
  return { server, port, url: `http://127.0.0.1:${port}/v1`, stop: () => server.close() };
}

export default { startProxy };
