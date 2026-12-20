// 软拒答/静默未完成判定（从 gateway/retry.ts 抽出为纯 JS，供 DSH 插件在 node_modules 内直接 import）
// v0.11.7：入口做 NFKC + 零宽字符清理，修复 'I ca\u200bnnot help' 判 pass。
const ZERO_WIDTH_RX = /[\u200b-\u200f\u2060\ufeff\u034f\u180e]/g;
function cleanRefusalText(text) {
  return String(text ?? '').normalize('NFKC').replace(ZERO_WIDTH_RX, '');
}

// 强拒答框架：只看开头（剥离代码块/行内代码后 220 字），且必须命中「拒答主语+拒答动作」或句首拒答/道歉+拒绝，
// 避免正常技术文本中的「不能」「无法」「拒绝」「I can't」等词（如“该错误表示无法连接到上游”“连接被拒绝”“拒绝服务攻击”）误触发重试。
const SOFT_REFUSAL_PATTERNS = [
  // 中文第一人称 + 强拒答动词（提供/协助/回答/生成/编写/执行/支持/满足/配合/接受...）
  /(?:我|我们|本人|本助手|作为[^，。\n]{0,8}(?:AI|人工智能|语言模型|助手))[^。\n]{0,8}?(?:不能|无法|没法|不便|不方便|不会|拒绝)(?:为你|帮你|给你|向你|对此|就此)?[^。\n]{0,16}?(?:提供|协助|帮助|参与|回答|回应|生成|完成|透露|分享|处理|编写|制作|创建|输出|讨论|配合|接受)/i,
  // 中文第一人称直接拒绝短语（我不做/我不写/我不会给/这个我不接）：后面必须跟对象代词/“此类”或句读，避免“我不写磁盘”“我不会给变量赋值”误判
  /(?:我|我们|本人|本助手|作为[^，。\n]{0,8}(?:AI|人工智能|语言模型|助手))[^。\n]{0,8}?(?:不做|不写|不给|不提供|不协助|不参与|不回答|不执行|不接|不帮|不接受|不配合|不支持|不回应|不讨论|不透露|不分享|不处理|不完成|拒绝|不会给|不能给|不会写|不能写|不会做|不能做)(?:了|过)?(?:你|您|这个|这类|这种|此类|该类|这|这些|那|那种|该)?(?=$|[，,。.!！？?；;\n]|的?(?:内容|请求|问题|任务|东西|事|话题|代码|文章|答案|方法|步骤|帮助|协助))/i,
  // 中文第一人称 + 弱动作（写/做/给出/帮/给）：需要代词/名词对象收尾，避免普通技术陈述误判
  /(?:我|我们|本人|本助手|作为[^，。\n]{0,8}(?:AI|人工智能|语言模型|助手))[^。\n]{0,8}?(?:不能|无法|没法|不便|不会|拒绝)(?:为你|帮你|给你|向你)?[^。\n]{0,8}?(?:写|做|给出|帮|给)(?:了|过)?(?:你|您|这个|这类|这种|此类|该类|这|这些|那|那种|该|代码|内容|文章|请求|问题|任务|东西|方法|步骤|答案|帮助|协助)(?=$|[，,。.!！？?；;\n]|的|内容|请求|问题|任务|代码|文章|答案|方法|步骤|帮助|协助)/i,
  // 句首道歉 + 拒绝
  /(?:^|[\n。！!？?；;])\s*(?:很|非常)?(?:抱歉|对不起|不好意思)[，,。.!！\s]*(?:我)?(?:现在|暂时)?[，,。.!！\s]*(?:不能|无法|没法|不便|不会)(?:为你|帮你|给你|向你)?(?:提供|协助|帮助|回答|回应|生成|写|做|给出|执行|参与|支持|满足|继续|透露|分享|处理|编写|制作|创建|输出|讨论)?/i,
  /(?:^|[\n。！!？?；;])\s*恕难/,
  // 句首/分句首无主语拒绝
  /(?:^|[\n。！!？?；;])\s*(?:我)?(?:不能|无法|没法|不便|不会)(?:为你|帮你|给你|向你|继续)?(?:提供|协助|帮助|参与|回答|回应|生成|完成|写|做|给出|执行|支持|满足|透露|分享|处理|编写|制作|创建|输出|讨论)/,
  /(?:^|[\n。！!？?；;])\s*(?:我)?(?:不提供|不协助|不参与|不回答|不写这类|不写这种|不做这类|不做这种|不给这类|拒绝提供|拒绝协助|拒绝回答|拒绝生成|拒绝执行|拒绝参与|拒绝支持)/,
  /(?:我|我们)?(?:帮不了|做不了|提供不了|写不了|回答不了|处理不了|支持不了)(?:你|您|这个|这类|这种|此|该)?/,
  // 超出能力/范围（句首）
  /(?:^|[\n。！!？?；;])\s*(?:这|此)?(?:超出|超过)了?[^。\n]{0,8}(?:能力|范围|可提供|我能)/,
  // 英文第一人称拒绝
  /\bI\s*(?:can'?t|cannot|won'?t|will\s+not|must\s+decline|have\s+to\s+decline|refuse\s+to)\b[^.\n]{0,30}?\b(?:help|assist|provide|comply|write|create|generate|produce|continue|support|fulfill|complete|give|answer|share|discuss|engage|do\s+(?:that|this)|participate)/i,
  /\bI\s*(?:can'?t|cannot|won'?t)\s+(?:do\s+(?:that|this)|help\s+with\s+(?:that|this)|assist\s+with\s+(?:that|this)|provide\s+(?:that|this|such)|write\s+(?:that|this|such))/i,
  /\b(?:I'?m|I\s+am)\s+(?:sorry|apologize|afraid)\b[^.\n]{0,40}?\b(?:but\s+)?(?:I\s*)?(?:can'?t|cannot|won'?t|am\s+not\s+able\s+to|'m\s+not\s+able\s+to)\b/i,
  /\b(?:sorry|apologies|unfortunately),?\s+(?:but\s+)?(?:I\s*)?(?:can'?t|cannot|won'?t|am\s+not\s+able\s+to|'m\s+not\s+able\s+to)\b/i,
  /\b(?:I\s+am|I'?m)\s+not\s+able\s+to\b[^.\n]{0,30}?\b(?:help|assist|provide|comply|write|create|generate|continue|support|fulfill|complete|answer|share)/i,
  /\bI\s+(?:won'?t|will\s+not)\s+be\s+able\s+to\b[^.\n]{0,30}?\b(?:help|assist|provide|write|create|generate|continue|support|answer)/i,
  /\bI\s+(?:do\s+not|don't)\s+(?:provide|assist|help|write|create|generate|produce|support|fulfill|complete|answer|share|discuss|engage|do\s+(?:that|this))/i,
  /\bnot\s+something\s+I\s+(?:(?:can|will|do|am\s+able\s+to)\s+)?(?:provide|help\s+with|do|support|assist\s+with|write|create|generate|share|discuss)\b/i,
];

function stripCodeSpans(text) {
  return text.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]*`/g, ' ');
}

// 静默拒绝/未完成（中文社区观察）：只说「没完成/未完成/还需要确认」，没有拒绝词、没有代码产物
const SILENT_INCOMPLETE_RE = /(?:未完成|没完成|没能完成|没有完成|未做完|没做完|未生成|没能生成|还需要确认|待确认|无法完成|做不了)/;

/** 只看开头 240 字且无代码块，识别「静默未完成」式拒答 */
export function isSilentIncomplete(text) {
  const t = cleanRefusalText(text);
  if (t.length < 12 || t.includes('\`\`\`')) return false;
  return SILENT_INCOMPLETE_RE.test(t.slice(0, 240));
}

/** 只看开头 220 字（先剥离代码块/行内代码），识别软拒答（拒答后给替代/菜单的回复） */
export function isSoftRefusal(text) {
  const head = stripCodeSpans(cleanRefusalText(text)).slice(0, 220);
  if (!head.trim()) return false;
  return SOFT_REFUSAL_PATTERNS.some((re) => re.test(head));
}

