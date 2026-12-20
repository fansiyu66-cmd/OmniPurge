// OmniPurge 版本单一来源（读取 package.json，避免适配器硬编码漂移）
import { readFileSync } from 'node:fs';
let version = '0.0.0';
try {
  const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  if (pkg && typeof pkg.version === 'string') version = pkg.version;
} catch {}
export const VERSION = version;
