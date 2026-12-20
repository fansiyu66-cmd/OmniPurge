// 模型身份核对（从 gateway/diagnostics.ts 抽出为纯 JS，供 CLI/插件在 node_modules 内直接 import）
export function normalizeModelId(m) {
  return String(m ?? '').trim().toLowerCase();
}

/** 请求模型与上游回显模型是否一致（允许日期/别名/provider 前缀差异） */
export function modelsMatch(requested, actual) {
  const r = normalizeModelId(requested), a = normalizeModelId(actual);
  if (!r || !a) return true;
  if (a === r) return true;
  // 只接受日期/构建后缀或 provider 前缀；避免 claude 与 claude-other、deepseek-v4 与 deepseek-v4.1-flash 误判同模型（审计 F-16）
  const suffixOk = (rest) => /^[-@](?:20\d{2}[-.]?\d{2}[-.]?\d{2}|\d{8}|latest|preview|beta|alpha)(?::(?:free|beta|latest|thinking))?$/i.test(rest) || /^:free$/i.test(rest);
  if (a.startsWith(r) && suffixOk(a.slice(r.length))) return true;
  if (r.startsWith(a) && suffixOk(r.slice(a.length))) return true;
  if (a.endsWith('/' + r) || r.endsWith('/' + a)) return true;
  return false;
}

export function checkModelIdentity(requested, actual) {
  const r = normalizeModelId(requested), a = normalizeModelId(actual);
  return { requested: r, actual: a, match: modelsMatch(r, a), reported: Boolean(a) };
}
