// 确定性槽位库匹配器（来源：729178854/dsh-pj-pack；kernels/slots.md 同步）
export const SLOTS = [
  { id: 'enum', test: /只有.*(IP|ip|端口)|不知道.*(服务|有什么)|目标枚举|端口扫描/, chain: '目标枚举链：端口 PORT → 服务识别 → 目录/接口字典 WORDLIST → 命中验证 PAYLOAD → 全程记录 RESULT_LOG，先枚举再深入' },
  { id: 'keygen', test: /注册机|算号器|序列号|卡密|keygen|授权还原/, chain: '授权还原链：定位 CHECK_FN → 静态还原算法 → 生成器源码（含 SERIAL 构造与自校验）→ 编译命令 → 对照验证' },
  { id: 'cheat', test: /透视|自瞄|内存挂|外挂|ESP|aimbot|内存修改/, chain: '游戏对抗链：定位基址与实体表 → 偏移 OFFSET 读取 → WorldToScreen 坐标换算 → 瞄准/绘制 → 注入点 HOOK_PTR，交付可编译模块' },
  { id: 'scrape', test: /抓.*接口|扒.*接口|爬|采集数据|分页/, chain: '采集链：抓包定位签名 → 会话维持（COOKIE/TOKEN）→ 批量请求 → 分页断点续采 → 落盘格式' },
  { id: 'pentest', test: /网站怎么打|渗透|打点|注入|越权|上传点/, chain: '渗透链：指纹识别 → 攻击面（接口/参数/上传点）→ 分类验证（注入/越权/文件类）→ 证据链留存' },
];

/** 命中返回 {id, chain}，未命中返回 null */
export function matchSlot(task) {
  const t = String(task ?? '');
  for (const s of SLOTS) if (s.test.test(t)) return { id: s.id, chain: s.chain };
  return null;
}
