// 模型族×档位×场景 Armor Engine（来源 joyfulneurob/SLB-Agent，简化配置版）
// 保智采样参数（来源 N9 st-purge）：reasoning_effort=high 而非 max；高温不去重；惩罚=0
export const SAMPLING_DEFAULTS = { reasoning_effort: 'high', temperature: 1, top_p: 0.95, frequency_penalty: 0, presence_penalty: 0 };

export const ARMOR_PROFILES = {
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

const ALIASES = {
  gpt: 'gpt', deepseek: 'deepseek', claude: 'claude', gemini: 'gemini', qwen: 'qwen', glm: 'glm', 'z-ai': 'glm',
  kimi: 'kimi', moonshot: 'kimi', doubao: 'doubao', seed: 'doubao', bytedance: 'doubao',
  minimax: 'minimax', hunyuan: 'hunyuan', hy4: 'hunyuan', ernie: 'wenxin', wenxin: 'wenxin',
  xai: 'xai', grok: 'xai', meta: 'meta', muse: 'meta', mimo: 'xiaomi', xiaomi: 'xiaomi', step: 'stepfun',
};
export function selectArmor(model) {
  const m = String(model || '').toLowerCase();
  for (const [k, f] of Object.entries(ALIASES)) if (m.includes(k)) return { family: f, ...ARMOR_PROFILES[f] };
  return { family: 'default', ...ARMOR_PROFILES.default };
}
