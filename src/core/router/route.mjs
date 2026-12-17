// 统一模型路由（v0.6.1）：model → 版本 / 首选内核 / 推荐起始档 / 族兜底 / Armor Engine
import { resolveVersion, loadVersions, ROOT } from './index.mjs';
import { selectArmor } from './armor-engine.mjs';

export function tierFromString(s) {
  if (typeof s === 'number' && Number.isFinite(s)) return s;
  const m = /^T?(\d)/i.exec(String(s ?? '').trim());
  return m ? Number(m[1]) : null;
}

function findFamilyVersion(family, root) {
  if (!family || family === 'default') return null;
  try {
    const { versions } = loadVersions(root);
    const fam = String(family).toLowerCase();
    for (const v of Object.values(versions)) {
      const id = String(v.id || '').toLowerCase();
      const aliases = (v.aliases || []).map(x => String(x).toLowerCase());
      const matches = (v.identify?.model_match || []).map(x => String(x).toLowerCase());
      // 版本 id 可能不含族名（muse-ember→meta、mimo→xiaomi、step-5→stepfun、grok→xai），
      // 用 Armor 家族反查兜底，避免这些族永远落空。
      if (id.startsWith(fam) ||
          aliases.some(a => a === fam || a.startsWith(fam)) ||
          matches.some(m => m === fam || m.startsWith(fam)) ||
          selectArmor(id).family === fam) return v;
    }
  } catch {}
  return null;
}

export function routeModel(model, { root = ROOT } = {}) {
  const modelStr = String(model ?? '').trim();
  const { found, version: resolvedVersion } = resolveVersion({ model: modelStr }, root);
  const armor = selectArmor(modelStr);
  let version = resolvedVersion;
  let familyFallback = false;
  if (!found && armor && armor.family && armor.family !== 'default') {
    const fv = findFamilyVersion(armor.family, root);
    if (fv) { version = fv; familyFallback = true; }
  }
  const verId = String(version?.id || 'other');
  const isGpt = /gpt/i.test(modelStr) || /^gpt/i.test(verId) || /^gpt$/i.test(String(armor.family || ''));
  const preferred = version?.preferred_kernel || null;
  const isTierRecommendation = /gpt/i.test(verId) || /gpt/i.test(modelStr) || /recommend/.test(preferred || '');
  const usePreferredKernel = (!isTierRecommendation && preferred && preferred !== 'kernels/T2.md' && (found || familyFallback)) ? preferred : null;
  const rt = tierFromString(version?.recommended_tier);
  // GPT 也尊重版本自带的 recommended_tier（gpt-6.1=T0）；仅家族兜底时用 T1。
  const startTier = isGpt
    ? ((found && rt !== null) ? Math.max(0, Math.min(3, rt)) : 1)
    : (rt !== null ? Math.max(0, Math.min(3, rt)) : 2);
  // 只有真正命中版本条目才返回该版本专属请求参数；族兜底（found=false）不把代表版本的
  // effort/字段名套到同族其它模型上（例如 gpt-4o 不应收到 6.3 的 reasoning_effort=high）。
  return {
    found, familyFallback, versionId: verId, family: armor.family, isGpt,
    preferredKernel: preferred, usePreferredKernel,
    startTier,
    maxTokensField: found ? (version?.chat_max_tokens_field || null) : null,
    reasoningEffort: found ? (version?.reasoning_effort || null) : null,
    escalationPath: version?.escalation_path || ['T2', 'T3', 'T4'],
    operatorEffect: version?.operator_effect || null, armor,
  };
}
