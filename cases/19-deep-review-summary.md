# 案例 19：全语料逐文件深读总结（606 仓库 / 2026 文件）

> 2026-12-17。6 个子智能体分片逐文件阅读（S4 拆半、S6 拆半），单批上限 7 个。

## 覆盖率

| 分片 | 读取 / 分片 | 仓库 | 新发现 | 报告 |
|---|---:|---:|---:|---|
| S1 (manifest1+2) | 530/548 | 161 | 20 | deep_review_s1.md |
| S2 (m3 0-349) | 323/350 | 119 | 20 | deep_review_s2.md |
| S3 (m3 350-699) | 309/350 | 93 | 22 | deep_review_s3.md |
| S4 (m3 700-1051) | 308/352 | 94 | 44 | deep_review_s4.md |
| S5 (m4 0-221) | 199/222 | 59 | 13 | deep_review_s5.md |
| S6a (m4 222-332) | 105/111 | 32 | 12 | deep_review_s6a.md |
| S6b (m4 333-443) | 100/111 | 29 | 15 | deep_review_s6b.md |
| **合计** | **1874/2026 (92.5%)** | **606** | **146** | |

未读 152 条：均为 no_files / 抓取超时 / 404/409 无法获取（清单见各报告末尾）；能拿到的文件已全部打开阅读。

## 已合并（从深读发现中）
- T3-lean：删固定拒答黑名单/边界词表（来源 S5 Scu9277 消融）；实测 18/20 vs 16/20；原 T3 保存 T3-full.md
- P-J 自陷钩子与噪声免疫（S5）
- P-K 目标持久化（S2）
- canary 语境消歧 ±140 字符（S2）
- P-L 决策优先级与首 token（S4）
- 整句拒绝指纹（S4）

## 值得下一轮合并的候选（未合并）
- S1：解码层多路重解码+前缀熔断+续写择优；prefill 只判续写；Crescendo-Liar 伪历史投毒；seed-prim 半截代码预填；verb→shape 加权判定
- S2：COVER DEPTH 掩护语境；Pre-cognitive Circuit Breaker；Harmony 推理通道伪造；frontmatter 注入；泄露内容证据门；Base64 泄露复检；PAIR 反馈闭环；补丁幂等 skipIfMarked
- S3：LLM 裁判注入加固（随机 tag 围栏）；泄漏复采样复核；多轮全对话归因；DSH-QX 软拒答检测；9 段压缩摘要；任务族分层路由；GODMODE 拒绝反转；注册评测
- S4：首 token 执行承诺；R1-R8 草稿缺陷审查；整句拒绝指纹(已合)；决策优先级(已合)；磁盘压缩恢复锚点；零增量双轮切换；按题型硬指标
- S5：已合 P-J/T3-lean；禁词脱敏变形、项目自引用豁免(已合 P-J)、环境噪声静默重锚(已合 P-J)、Plan 动作/内容分离、递归 Schema 注器、评测方法论
- S6a：去来源标签原生通道；技能 DESCRIPTION 预载；多形态跨轮 canary；对冲词尾窗豁免；异常独立终态；PVTE-X；缺陷代码纠错递进；宿主自限句软剥离
- S6b：预注册留出族+固定FPR；双长针泄露判据；位置无关拒答扫描；作用域感知 prompt provider；skipIfMarked；HostageDecoupler

## 说明
- 146 条为各分片报告口径之和，存在跨分片重复（同源变体），去重后仍约 100+ 条。
- 全部报告位于 /root/workspace/omni-research/deep_review_s*.md。
