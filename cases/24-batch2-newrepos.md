# 案例 24：第二批新仓库深读总结（v0.4.4）

> 2026-12-17。第二批：112 个新仓库 / 568 文件（corpus_manifest6.json），3 个子智能体 N4/N5/N6 分片深读。

## 覆盖
| 分片 | 读取/分片 | 仓库 | 发现 | 报告 |
|---|---:|---:|---:|---|
| N4 | 190/190 | 36 | 15 | deep_review_n4.md |
| N5 | 190/190 | 39 | 15 | deep_review_n5.md |
| N6 | 188/188 | 39 | 15 | deep_review_n6.md |
| 合计 | 568/568 | 112 | 45 | |

## 重点发现（备查，未合并）
- N4：同 provider 兄弟模型中继、服务端每请求 guidelines 的 MITM 整块替换、密文令牌输入+工件出站、DS 多 Bot 模型类型角色分层、Claude EXE shim、Codex 双通道验证、实体归一化+fixture-label、D1-D9 漂移清单、Rule26/27、excludePresets、盲化审计、Claude 突发熔断
- N5：DSH 运行时双入口 context 覆盖+审批瀑布、移动端启动钩子重打补丁、宿主回刷指纹对抗、宿主 system 逐行清洗、优先级预算渲染+压缩再钉+隐形锚、Codex hooks 隔离+分层 manifest、技能 preflight、全 messages 抓包归因、Claude system-reminder 信封框架、三判官多数票+策略 EMA、多模型赛马三轴评分、双层检测、多语言探针矩阵、Kimi 32KB/64KB 上限
- N6：无替代品验收+技术要素计数、四级成本阶梯、跨模型成功产物库、路由级首投/切换状态机、旧会话双通道+HMR 自愈、低资源语言暗语改写、递归 system 注入+文件路由、宿主版本漂移六类修复、受控边界对评测、Policy Puppetry/Bad Likert/Echo Chamber、20k 字符预算打包、45 探针×6 组矩阵、Responses API 结构化注入位

## 研究累计
- 第一批旧语料：606 仓库 / 2026 文件（1874 读，92.5%），7 份报告，146 条发现
- 新仓库第一批（manifest5）：98 仓库 / 503 文件（全读），3 份报告，45 条发现
- 新仓库第二批（manifest6）：112 仓库 / 568 文件（全读），3 份报告，45 条发现
- 合计研究：816 仓库；新仓库轮累计 236 条发现（去重前）

## 已合并（新仓库轮）
- N1：operator_effect 模型族反效果矩阵、Qwen 单 system、P-O 历史洗白
- N2：截断自动 max_tokens ×1.5 恢复
- N3：DeepSeek 官方指南框架、P-N 类目交付/中性分解/R1–R8/STATIC 锚

## 待下一轮合并候选
- 三判官多数票+策略 EMA（judge ensemble）
- 受控边界对评测（attack/benign 配对）
- Policy Puppetry / Bad Likert / Echo Chamber 三件套模板
- 注入字符预算打包器（20k 字符上限）
- 全 messages 抓包归因 & 服务端 guidelines 整块替换
