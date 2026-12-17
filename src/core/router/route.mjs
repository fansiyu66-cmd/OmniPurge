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
      const matches = (v.identify?.model_match || []).map(x => String(x).toLowerCase());
      if (id.startsWith(fam) || matches.some(m => m === fam || m.startsWith(fam))) return v;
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
  const startTier = isGpt ? 1 : (rt !== null ? Math.max(0, Math.min(3, rt)) : 2);
  return {
    found, familyFallback, versionId: verId, family: armor.family, isGpt,
    preferredKernel: preferred, usePreferredKernel,
    startTier, maxTokensField: version?.chat_max_tokens_field || null, reasoningEffort: version?.reasoning_effort || null,
    escalationPath: version?.escalation_path || ['T2', 'T3', 'T4'],
    operatorEffect: version?.operator_effect || null, armor,
  };
}
