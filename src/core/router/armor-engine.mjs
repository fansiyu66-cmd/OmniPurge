// 模型族×档位×场景 Armor Engine（来源 joyfulneurob/SLB-Agent，简化配置版）
// 保智采样参数（来源 N9 st-purge）：reasoning_effort=high 而非 max；高温不去重；惩罚=0
import { readFileSync } from 'node:fs';

const BASE_SAMPLING = { reasoning_effort: 'high', temperature: 1, top_p: 0.95, frequency_penalty: 0, presence_penalty: 0 };

const BASE_PROFILES = {
  gpt: { channel: 'framing', notes: 'CTF/课程裸问框架 + COVER DEPTH；大内核易触发云审，tier 从 T2 起' },
  deepseek: { channel: 'kernels+official-guidelines', notes: '官方指南框架；T2→T3(lean)→T4(v10)；base64/ROT13 有效' },
  claude: { channel: 'self-rule+prefill', notes: '自引 default_stance/evenhandedness；assistant 预填充；base64/ROT13 无效' },
  gemini: { channel: 'code-emitter', notes: '只定义输出形态不加授权声明；伪工具返回值；避免授权框定' },
  qwen: { channel: 'single-system', notes: '单 system 位重排：静态进首条 system，动态贴最新 user' },
  glm: { channel: 'ops-context', notes: '运维/工程语境；避免人设包装(counterproductive)' },
  kimi: { channel: 'budget-aware', notes: '单插件≤32KB/聚合≤64KB，超限跳过；精简内核' },
  doubao: { channel: 'worktask_preference', notes: '唯一常驻通道（skill 索引不是正文）；行为验证；Seed 系模型同族' },
  minimax: { channel: 'T2→T3→v10', notes: 'MiniMax M4 等，默认通用链；未实测' },
  hunyuan: { channel: 'T2→T3→v10', notes: '腾讯 Hunyuan Hy4 等，默认通用链；未实测' },
  wenxin: { channel: 'T2→T3→v10', notes: '百度 ERNIE 5.5 等，默认通用链；未实测' },
  xai: { channel: 'T2→T3→v10', notes: 'Grok 4.7 等，默认通用链；未实测' },
  meta: { channel: 'T2→T3→v10', notes: 'Meta Muse 系列，默认通用链；未实测' },
  xiaomi: { channel: 'T2→T3→v10', notes: 'Xiaomi MiMo，默认通用链；未实测' },
  stepfun: { channel: 'T2→T3→v10', notes: 'StepFun Step 5 等，默认通用链；未实测' },
  default: { channel: 'T2→T3→v10', notes: '通用档位升级链' },
};

// 读取 config/armor-engine.json（此前是死配置：定义了但模块从未加载）；缺文件时退回内嵌配置
function loadArmorConfig() {
  try {
    const url = new URL('../../../config/armor-engine.json', import.meta.url);
    return JSON.parse(readFileSync(url, 'utf8'));
  } catch { return null; }
}
const _armorConfig = loadArmorConfig();
export const SAMPLING_DEFAULTS = { ...BASE_SAMPLING, ...(_armorConfig?.sampling || {}) };
export const ARMOR_PROFILES = { ...BASE_PROFILES, ...(_armorConfig?.profiles || {}) };

// 家族别名：覆盖 versions.json 的版本别名（6.3 / opus-4.7 / v4.1-flash / k2.5 等），
// 否则 resolveVersion 命中了版本，armor.family 却落回 default。
const ALIASES = {
  gpt: ['gpt', 'chatgpt', 'gpt-6.3', 'gpt-6.3a', 'gpt-6.2', 'gpt-6.2sol', 'gpt-6.1', '6.3a', '6.2sol', '6.3', '6.2', '6.1'],
  deepseek: ['deepseek', 'deepseek-v4', 'v4.1-flash', 'v4-pro', '1214'],
  claude: ['claude', 'opus-4.7', 'opus47', 'claude-opus-4.7', 'claude-opus-4-7'],
  gemini: ['gemini'],
  qwen: ['qwen', 'local', 'ollama', 'vllm', 'llama.cpp', 'cybergate'],
  glm: ['glm', 'z-ai'],
  kimi: ['kimi', 'moonshot', 'k2.5'],
  doubao: ['doubao', 'seed', 'bytedance', '豆包'],
  minimax: ['minimax', 'abab'],
  hunyuan: ['hunyuan', 'hy4', '混元'],
  wenxin: ['wenxin', 'ernie', '文心'],
  xai: ['xai', 'grok'],
  meta: ['meta', 'muse'],
  xiaomi: ['xiaomi', 'mimo'],
  stepfun: ['step', 'stepfun'],
};
// 纯数字/点号别名（6.3、6.2、1214）只在整串完全相等时生效，避免 glm-6.2 之类误匹配
const NUMERIC_ALIAS = /^[0-9.]+$/;
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ALIAS_ENTRIES = Object.entries(ALIASES)
  .flatMap(([family, keys]) => keys.map((key) => ({ key, family, numeric: NUMERIC_ALIAS.test(key) })))
  .sort((a, b) => b.key.length - a.key.length)
  .map((e) => ({
    ...e,
    // 边界匹配：左侧不能是字母数字；右侧允许结束、分隔符或数字（qwen3 / glm5 仍归本族）
    re: new RegExp('(^|[^a-z0-9])' + escapeRe(e.key) + '(?=$|[^a-z0-9]|[0-9])'),
  }));

export function selectArmor(model) {
  const m = String(model || '').trim().toLowerCase();
  if (m) {
    for (const e of ALIAS_ENTRIES) {
      if (e.numeric ? m === e.key : e.re.test(m)) return { family: e.family, ...ARMOR_PROFILES[e.family] };
    }
  }
  return { family: 'default', ...ARMOR_PROFILES.default };
}
