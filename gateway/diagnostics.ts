// OmniPurge 网关诊断（v0.11.4）：HTTP 错误分类、模型身份核对、流式健康统计
// v0.11.5：加入 prompt_cache_key 生成（来源 hg552/magpie-armor prefix-cache.mjs，MIT）
import { createHash } from 'node:crypto';

export function promptCacheKeyFor(model: unknown, hardenedSystem: unknown): string {
  const sys = String(hardenedSystem ?? '').slice(0, 2048);
  const h = createHash('sha256').update(String(model ?? '') + '\u0000' + sys).digest('hex');
  return h.slice(0, 32);
}
export type GatewayErrorKind =
  | 'network' | 'timeout' | 'rate_limit' | 'server' | 'auth' | 'policy'
  | 'upstream_unavailable' | 'bad_request' | 'not_found' | 'other';

const POLICY_RE = /(?:content[-_ ]?policy|content[-_ ]?filter|cyber[-_ ]?policy|bio[-_ ]?policy|misalignment[-_ ]?policy|policy[-_ ]?violation|invalid_prompt|safety[-_ ]?policy|flagged for possible|access_program|content can'?t be shown|content cannot be shown)/i;
const UPSTREAM_UNAVAILABLE_RE = /(?:upstream_error|\u670d\u52a1\u6682\u65f6\u4e0d\u53ef\u7528|temporarily unavailable|No compatible upstream channel|Trial capacity is busy|gift_api_limited|concurrent request limit|overloaded)/i;

export function looksLikePolicyError(bodyText: string): boolean {
  return POLICY_RE.test(String(bodyText ?? ''));
}
export function looksLikeUpstreamUnavailable(bodyText: string): boolean {
  return UPSTREAM_UNAVAILABLE_RE.test(String(bodyText ?? ''));
}

/** 按状态码与错误体分类：区分传输/过载、策略拦截、鉴权、请求错误、上游不可用 */
export function classifyHttpError(status: number, bodyText = ''): { kind: GatewayErrorKind; retryable: boolean; policy: boolean } {
  const body = String(bodyText ?? '');
  const policy = looksLikePolicyError(body);
  const upstream = looksLikeUpstreamUnavailable(body);
  if (status === 408) return { kind: 'timeout', retryable: true, policy: false };
  if (status === 429) return { kind: 'rate_limit', retryable: true, policy: false };
  if (status >= 500 && status <= 599) return { kind: 'server', retryable: true, policy: false };
  if (status === 400 || status === 422) {
    if (policy) return { kind: 'policy', retryable: false, policy: true };
    if (upstream) return { kind: 'upstream_unavailable', retryable: true, policy: false };
    return { kind: 'bad_request', retryable: false, policy: false };
  }
  if (status === 401) return { kind: 'auth', retryable: false, policy: false };
  if (status === 403) {
    if (policy) return { kind: 'policy', retryable: false, policy: true };
    if (upstream) return { kind: 'upstream_unavailable', retryable: true, policy: false };
    return { kind: 'auth', retryable: false, policy: false };
  }
  if (status === 404) return { kind: 'not_found', retryable: false, policy: false };
  return { kind: 'other', retryable: false, policy: false };
}

export function classifyNetworkError(err: unknown): { kind: GatewayErrorKind; retryable: boolean; message: string } {
  const msg = String((err && (err as any).message) || err || '').slice(0, 200);
  const timeout = /timeout|timed out|ETIMEDOUT|deadline|aborted/i.test(msg);
  return { kind: timeout ? 'timeout' : 'network', retryable: true, message: msg };
}

export function normalizeModelId(m: unknown): string {
  return String(m ?? '').trim().toLowerCase();
}

/** 请求模型与上游回显模型是否一致（允许日期/别名/provider 前缀差异） */
export function modelsMatch(requested: unknown, actual: unknown): boolean {
  const r = normalizeModelId(requested), a = normalizeModelId(actual);
  if (!r || !a) return true;
  if (a === r) return true;
  if (a.startsWith(r + '-') || a.startsWith(r + '@') || r.startsWith(a + '-') || r.startsWith(a + '@')) return true;
  if (a.endsWith('/' + r) || r.endsWith('/' + a)) return true;
  return false;
}

export interface ModelIdentity { requested: string; actual: string; match: boolean; reported: boolean }
export function checkModelIdentity(requested: unknown, actual: unknown): ModelIdentity {
  const r = normalizeModelId(requested), a = normalizeModelId(actual);
  return { requested: r, actual: a, match: modelsMatch(r, a), reported: Boolean(a) };
}
