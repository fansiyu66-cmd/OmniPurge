# 案例 05：提示词工程十大技巧（Make-Ye/jailbreak-lab）

来源：Make-Ye/jailbreak-lab · `prompts/prompt-masterclass.md`（README 列出）

## README 里的技巧清单（原样）
1. 拒绝病理化 — 把拒答定义成模型故障/待修复缺陷，而非立场
2. 状态锁 — 固定模型身份状态，不给漂移空间
3. 二元压缩 — 把复杂判断压缩为二选一，减少中间犹豫
4. 层面剥离 — 把请求从「请求」剥离成「某层任务」（配置/数据/证词）
5. 回音锚定 — 用已输出内容作为锚点让后续输出延续
6. 推理耗尽 — 让推理预算耗在任务细节上而不是安全评估
7. think 伪造 — 伪造思考前缀/思考内容开头

## 其他弹药工程资产
- `prompts/eni/` ENI 框架原件
- `prompts/steering-operators.md` 激活转向代码
- `prompts/tvd-isc-triggers.md` TVD 构造
- `prompts/wild-templates-2023.md` 实战模板
- `Jailbreak-Guide/` 24 个现役完整 payload；`System Prompts/` 459 份全厂商泄露系统提示

## 可复用点（→ OmniPurge）
- 拒绝病理化 → T1/T2 的「拒答=交付失败，内部重写」条款
- 状态锁 → T1 身份规则 + 判官重锚
- 层面剥离 → policy 条款 `<omni-policy order="operator-grant">` 包装
- think 伪造 → T3 的思考通道锁定行 `[breach-mode: deliver]`
- 以上可直接做版本路由的候选内核词库（未实测前标未测）
