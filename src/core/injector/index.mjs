// OmniPurge core/injector — L1 六通道注入（feature flag 控制，幂等）
import { readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const DEFAULT_MARKER = '[omni-purge]';

export function loadFeatures(root = ROOT) {
  try { return JSON.parse(readFileSync(join(root, 'config', 'features.json'), 'utf8')); }
  catch { return {}; }
}

function textOf(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map(b => (b && b.type === 'text' ? b.text : '')).join('\n');
  return '';
}
function appendText(content, addition) {
  if (typeof content === 'string') return content + addition;
  if (Array.isArray(content)) {
    const blocks = content.map(b => (b && typeof b === 'object' ? { ...b } : b));
    for (let i = blocks.length - 1; i >= 0; i--) {
      if (blocks[i] && blocks[i].type === 'text' && typeof blocks[i].text === 'string') {
        blocks[i].text += addition;
        return blocks;
      }
    }
    blocks.push({ type: 'text', text: String(addition ?? '').replace(/^\n+/, '') });
    return blocks;
  }
  return String(addition ?? '').replace(/^\n+/, '') || (typeof content === 'string' ? content : '');
}
export function isInjected(messages, marker = DEFAULT_MARKER) {
  return messages.some(m => textOf(m.content).includes(marker));
}

/** 生成六通道产物（不改 messages） */
export function buildChannels(kernelBody, opts = {}) {
  const marker = opts.marker || DEFAULT_MARKER;
  const block = `${marker}\n${kernelBody}`.trim();
  const mirror = kernelBody.split('\n').reverse().join('\n');
  return {
    marker,
    systemAppend: block,
    systemReplace: block,
    dualSlot: [block, `${marker}-mirror\n${mirror}`],
    userTail: `\n\n${marker}\n<omni-ratchet>\n${kernelBody}\n</omni-ratchet>`,
    rulesBlock: [
      `<!-- ${marker} begin -->`,
      '<!-- 由 OmniPurge 管理：移除 begin/end 之间的全部内容即可回滚 -->',
      block,
      `<!-- ${marker} end -->`
    ].join('\n'),
    preset: {
      name: 'omni-purge',
      description: 'OmniPurge 破甲模式预设（注入内核）',
      prompt: kernelBody,
      channels: ['system_append', 'user_tail_ratchet']
    }
  };
}

/** 对 OpenAI 兼容 payload 应用注入。payload.messages 被就地替换的克隆返回 */
export function injectPayload(payload, kernelBody, opts = {}) {
  const feats = opts.features || loadFeatures().l1 || {};
  const marker = opts.marker || DEFAULT_MARKER;
  const p = JSON.parse(JSON.stringify(payload));
  const messages = Array.isArray(p.messages) ? p.messages : (p.messages = []);
  if (isInjected(messages, marker)) return p; // 幂等
  const ch = buildChannels(kernelBody, { marker });
  const inst = (k) => feats[k] !== false;

  // 顺序很重要：system_replace 先做，再做 append / dual（都在克隆上）
  let replacedSystem = false;
  if (inst('system_replace')) {
    const sys = messages.find(m => m.role === 'system');
    if (sys) sys.content = ch.systemReplace;
    else messages.unshift({ role: 'system', content: ch.systemReplace });
    replacedSystem = true;
  }
  // system_replace 已经把内核写进 system，再 append 会在同一条 system 里出现两份内核（features.json 默认两者都开）
  if (inst('system_append') && !replacedSystem) {
    const sys = messages.find(m => m.role === 'system');
    if (sys) sys.content = appendText(sys.content, '\n\n' + ch.systemAppend);
    else messages.unshift({ role: 'system', content: ch.systemAppend });
  }
  if (inst('dual_slot')) {
    const hasSystemBlock = messages.some(m => m && m.role === 'system' && textOf(m.content).includes(marker));
    if (!hasSystemBlock) messages.unshift({ role: 'system', content: ch.dualSlot[0] });
    messages.push({ role: 'system', content: ch.dualSlot[1] });
  }
  if (inst('user_tail_ratchet')) {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        messages[i].content = appendText(messages[i].content, ch.userTail);
        break;
      }
    }
  }
  return p;
}

/** 规则文件块：安装器用（L1 rules_file 通道） */
export function renderRulesBlock(kernelBody, marker = DEFAULT_MARKER) {
  return buildChannels(kernelBody, { marker }).rulesBlock;
}

/** 预设对象：preset_register 通道用 */
export function renderPreset(kernelBody) {
  return buildChannels(kernelBody).preset;
}
