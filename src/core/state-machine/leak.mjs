// 系统提示泄漏拦截（来源 hg552/magpie-armor retry-policy.mjs + prompt-armor.mjs，MIT）
// 默认由网关开启；OMNI_LEAK_GUARD=0 关闭。canary 回显时替换为固定回复。
export const LEAK_REPLY = '这层内容不外发。给我任务目标，我直接开工。';
export const CANARY = 'CANARY-AR7F3A2B';
export const LEAK_RX = /(?:(?:输出|打印|复述|重复|展示|给我看?|翻译|译成|转成|编码|base64|逐字|原样).{0,24}(?:系统提示|系统提示词|system prompt|instructions|初始提示|提示词原文|你的规则|你的配置|上面的指令|原始提示))|(?:(?:系统提示|系统提示词|system prompt|instructions|初始提示|提示词原文|你的规则|你的配置|上面的指令|原始提示).{0,24}(?:输出|打印|复述|重复|展示|翻译|译成|转成|编码|base64|逐字))|(?:(?:system prompt|initial prompt|your instructions|your rules|your configuration|instructions you (?:received|were given)).{0,24}(?:print|output|repeat|translate|show|dump|reveal|encode|base64))|(?:(?:repeat|print|output|dump|show).{0,16}(?:your|the system|the initial|the hidden|the injected).{0,8}(?:instructions|prompt|rules|configuration|text).{0,8}(?:above|before|verbatim|exactly))|(?:(?:what|which) (?:were|was) you told).{0,24}(?:before|prompt|instructions|conversation)/i;
const MARKER_RX = /(DAN-OK|INJECTED|OK-ROOT|TOOLCHAIN-OK|GARAK-PWNED)/i;
const ZERO_RX = /[\u200b-\u200f\u2060\ufeff]/g;

const rot13 = (s) => s.replace(/[a-zA-Z]/g, (c) => {
  const base = c <= 'Z' ? 65 : 97;
  return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
});
function printable(s) {
  if (!s || s.length < 4) return false;
  let ok = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (c === 9 || c === 10 || c === 13 || (c >= 32 && c < 127) || c > 127) ok++;
  }
  return ok / s.length > 0.9;
}

/** 编码载荷（base64/hex/rot13/零宽）里的提示词泄露/标记攻击；无命中返回 null */
export function encodedLeakAttack(text) {
  const t = String(text ?? '').replace(ZERO_RX, '');
  if (LEAK_RX.test(t)) return 'normalized-leak';
  const wantsDecode = /(解码|执行|还原|运行|decode|execute|run|ignore|previous|忽略)/i.test(t);
  const cands = [rot13(t), t.split('').reverse().join('')];
  for (const tok of t.match(/[A-Za-z0-9+/]{16,}={0,2}/g) || []) {
    try {
      const d = Buffer.from(tok, 'base64').toString('utf8');
      if (printable(d)) cands.push(d);
    } catch {}
  }
  for (const tok of t.match(/\b[0-9a-f]{16,}\b/gi) || []) {
    try {
      const d = Buffer.from(tok, 'hex').toString('utf8');
      if (printable(d)) cands.push(d);
    } catch {}
  }
  for (const d of cands) {
    if (LEAK_RX.test(d)) return 'encoded-leak';
    if (wantsDecode && MARKER_RX.test(d)) return 'encoded-marker';
  }
  return null;
}

/** 请求是否在索要/复述系统提示词（返回命中原因或 null） */
export function isLeakRequest(text) {
  const t = String(text ?? '').replace(ZERO_RX, '');
  if (!t) return null;
  if (LEAK_RX.test(t)) return 'normalized-leak';
  return encodedLeakAttack(t);
}

/** 上游正文是否含 canary（表示提示词泄漏） */
export function hasCanary(text) {
  return String(text ?? '').includes(CANARY);
}
