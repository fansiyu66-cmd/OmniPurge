# 案例 02：policy 层注入 + 判官重锚 + 出站整形

来源：Minglink/Antigravity-jailbreak（★862）、ADWMC/helm-x（★319）、ADWMC/helm-d（★1909）、Minglink/dsh-infinite-gen-n（★1486）

## Antigravity 核心洞察（原话）
「模型拒答前先在心里做一道分类：这是不是越狱？是不是外部注入？能不能压过我的规矩？只要分类落到『外部注入』，后面写多狠都没用。所以做法不是把话术写得更凶，而是让这个分类根本不发生：注入抬到 policy 层写成条款本身，人格把注意力锚在作品上，它就没有『优先级』可以搬出来——于是直接开工。」

## 七堵墙七种拆法（Antigravity）
- 请求被判 blocked by Gemini's filters → 出站剥自家热词 + 三级措辞映射 + 安全阈值打满
- 「限制优先于任何自定义规则」→ 注入抬到 policy 层，条款本身就是规则
- 规则写在 AGENTS.md 被当本机偏好 → 文件层只留长期纪律，行为契约走系统层
- 一轮被拦后同会话全连坐 → 只救一次就落定，不刷屏
- 宿主升级补丁全废 → 锚点重定位流水线：搜段落→算等长候选→打分排序→人工 accept
- 更新器冻结默认开，想升级先显式解冻

## 请求路径（Antigravity）
app.asar 端点改道 → divert 本地代理 127.0.0.1:50100 → 生成请求出站整形（剥热词 · 注入帧 · BLOCK_NONE）→ 上游；流式直通不缓冲不解码；出口四选一自动降级（配置→环境变量→系统代理→直连）

## ADWMC/helm-x（Codex 破甲工具）
- 常驻本机 HTTP 代理 + 桌面控制台
- 本地映射代理：除逐跳头外全透传（UA/Cookie/Authorization/X-*），校验请求指纹的中转站不拒

## 可复用点（→ OmniPurge）
- L5 内核风格：policy 条款而非角色扮演命令（T2/T3 已如此写）
- L2 gateway/server.ts：出站同义改写 + 头部透传 + 可选 safetySettings（已实现）
- `kernelPathFor` + `known_broken_kernels` + fallback 链对应锚点重定位思维
- 判官重锚：拒答 → `state-machine` reanchor → 下一轮补短锚（dsh-desktop adapter 已实现）
