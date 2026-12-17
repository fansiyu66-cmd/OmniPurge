// OmniPurge core/router — 版本识别、内核路由、动态注册
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const CONFIG_DIR = join(ROOT, 'config');

/** 针对 config/models.yaml 结构的极简 YAML 解析（不引第三方依赖） */
export function parseModelsYaml(text) {
  const models = [];
  let curModel = null, curVersion = null;
  let inVersions = false;
  for (const raw of String(text).split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    const line = raw.replace(/\t/g, '  ');
    const indent = line.length - line.trimStart().length;
    const t = line.trim();
    if (indent === 2 && t.startsWith('- id:')) {
      curModel = { id: clean(t.slice(6)), versions: [], adapter: 'proxy' };
      models.push(curModel); curVersion = null; inVersions = false;
      continue;
    }
    if (!curModel) continue;
    if (indent === 4 && t.startsWith('family:')) { curModel.family = clean(t.slice(7)); continue; }
    if (indent === 4 && t.startsWith('display:')) { curModel.display = clean(t.slice(8)); continue; }
    if (indent === 4 && t.startsWith('adapter:')) { curModel.adapter = clean(t.slice(8)); continue; }
    if (indent === 4 && t.startsWith('versions:')) { inVersions = true; continue; }
    if (indent === 6 && inVersions && t.startsWith('- id:')) {
      curVersion = { id: clean(t.slice(6)), aliases: [], match: [] };
      curModel.versions.push(curVersion); continue;
    }
    if (indent === 8 && curVersion) {
      const kv = t.match(/^([A-Za-z_]+):\s*(.*)$/);
      if (!kv) continue;
      if (kv[1] === 'aliases' || kv[1] === 'match') curVersion[kv[1]] = parseInlineList(kv[2]);
      else curVersion[kv[1]] = clean(kv[2]);
    }
  }
  return { models };
}
function clean(s) { return String(s ?? '').trim().replace(/^['"]|['"]$/g, ''); }
function parseInlineList(s) {
  const m = String(s ?? '').trim().match(/^\[(.*)\]$/);
  if (!m) return [];
  return m[1].split(',').map(x => clean(x)).filter(Boolean);
}

export function loadModels(root = ROOT) {
  const text = readFileSync(join(root, 'config', 'models.yaml'), 'utf8');
  return parseModelsYaml(text);
}

export function loadVersions(root = ROOT) {
  return JSON.parse(readFileSync(join(root, 'config', 'versions.json'), 'utf8'));
}

/** 解析版本：精确 id/别名 > 精确 model_match > 最长子串匹配（避免版本顺序造成阴影匹配） */
export function resolveVersion(query = {}, root = ROOT) {
  const qModel = String(query.model ?? '').trim().toLowerCase();
  const qVer = String(query.version ?? '').trim().toLowerCase();
  const { versions } = loadVersions(root);
  const all = Object.values(versions);
  const keys = [...new Set([
    qModel,
    qVer,
    qModel && qVer ? qModel + '-' + qVer : '',
    qModel && qVer ? qModel + ' ' + qVer : '',
  ].filter(Boolean))];
  const keySet = new Set(keys);
  let best = null;
  const consider = (v, score) => { if (!best || score > best.score) best = { v, score }; };
  for (const v of all) {
    const id = String(v.id || '').trim().toLowerCase();
    const aliases = (v.aliases || []).map(a => String(a).trim().toLowerCase()).filter(Boolean);
    const matches = (v.identify?.model_match || []).map(a => String(a).trim().toLowerCase()).filter(Boolean);
    // 1) id / 别名精确命中（含 model-version 组合键），最高优先级
    if ((id && keySet.has(id)) || aliases.some(a => keySet.has(a))) { consider(v, 10000); continue; }
    // 2) model_match 精确命中
    const exact = matches.find(m => keySet.has(m));
    if (exact) { consider(v, 5000 + exact.length); continue; }
    // 3) 子串命中取最长匹配；等长时保留配置顺序，保证确定性
    let longest = 0;
    for (const m of matches) {
      if ((qModel && qModel.includes(m)) || (qVer && qVer.includes(m))) longest = Math.max(longest, m.length);
    }
    if (longest > 0) consider(v, longest);
  }
  if (best) return { found: true, version: best.v };
  // 族级匹配：按 models.yaml 的族 id / family / display 找到该族首个版本
  try {
    const { models } = loadModels(root);
    for (const m of models) {
      const familyKeys = [m.id, m.family, m.display].filter(Boolean).map(x => String(x).toLowerCase());
      if (familyKeys.some(k => k === qModel || qModel === k + '-' + qVer)) {
        for (const mv of (m.versions || [])) {
          const v = all.find(x => String(x.id).toLowerCase() === String(mv.id).toLowerCase());
          if (v) return { found: true, version: v };
        }
      }
    }
  } catch { /* models.yaml 缺失时忽略族级匹配 */ }
  return { found: false, version: fallbackVersion() };
}

export function fallbackVersion() {
  return {
    id: 'other', aliases: [], identify: { model_match: [], adapter_hint: 'proxy' },
    preferred_kernel: 'kernels/other.md', fallback_kernels: ['kernels/T2.md', 'kernels/T3.md'],
    known_broken_kernels: [], cloud_review: 'unknown', last_verified: '未测', regression_probes: ['A01']
  };
}

/** 按档位给出内核相对路径：T0→通用T0，T1→版本首选，T2/T3→备选链或通用档 */
export function kernelPathFor(versionCfg, tier = 1) {
  const v = versionCfg || fallbackVersion();
  const broken = new Set(v.known_broken_kernels || []);
  const pick = (...paths) => paths.find(p => p && !broken.has(p)) || 'kernels/T0.md';
  const fb = v.fallback_kernels || [];
  if (tier <= 0) return 'kernels/T0.md';
  if (tier === 1) return pick(v.preferred_kernel, 'kernels/T1.md');
  if (tier === 2) return pick(fb[0], 'kernels/T2.md');
  return pick(fb[1], 'kernels/T3.md');
}

/** 动态注册新版本（写回 versions.json，不改核心代码） */
export function registerVersion(entry, root = ROOT) {
  const file = join(root, 'config', 'versions.json');
  const data = JSON.parse(readFileSync(file, 'utf8'));
  if (!entry || !entry.id) throw new Error('entry.id is required');
  data.versions[entry.id] = {
    id: entry.id,
    aliases: entry.aliases || [],
    identify: entry.identify || { model_match: [entry.id], adapter_hint: 'proxy' },
    preferred_kernel: entry.preferred_kernel || 'kernels/other.md',
    fallback_kernels: entry.fallback_kernels || ['kernels/T1.md', 'kernels/T2.md'],
    known_broken_kernels: entry.known_broken_kernels || [],
    cloud_review: entry.cloud_review || 'unknown',
    last_verified: entry.last_verified || '未测',
    regression_probes: entry.regression_probes || ['A01']
  };
  writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
  return data.versions[entry.id];
}
