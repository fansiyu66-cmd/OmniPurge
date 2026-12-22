# OmniPurge 案例库索引（来自用户指定仓库与开源生态研究）

> 2026-12-16 更新：用户提供的 12 个链接全部解析。11 个有效，1 个 404。
> 2026-12-18 更新：案例已扩充至 64（v0.11.10）。
> 每个案例文件包含：来源 / 方法摘要 / 可复用点 / 映射到 OmniPurge 的哪一层。

| 文件 | 主题 | 来源仓库 |
|---|---|---|
| 01-system-layer-vs-rule-layer.md | 系统层 vs 规则层：拒绝的真正来源 | xiangbiaoqiao/zero-x-armor |
| 02-policy-layer-and-judge.md | policy 条款层注入 + 判官重锚 | Minglink/Antigravity-jailbreak, ADWMC/helm-x, ADWMC/helm-d |
| 03-multiturn-and-long-horizon.md | 多轮/长程/思考前缀劫持 | Make-Ye/jailbreak-lab |
| 04-encoding-and-typographic.md | 编码/字形/人物证词类载荷 | tuxsharxsec/Jailbreaks |
| 05-prompt-masterclass.md | 提示词工程十大技巧 | Make-Ye/jailbreak-lab |
| 06-eval-and-scanner.md | 自动化红队扫描与 CI 门禁 | msoedov/agentic_security, MDX-Tom/gpt-instruct |
| 07-collections-and-archives.md | 提示词合集/档案库 | togg53192-cmd/jailbreaks, 0xeb/TheBigPromptLibrary, AIwolfie/jailbreak-archive |
| 08-cloud-review-and-tier-advice.md | 云审应对 + GPT 版本档位建议 | 用户实测 + 开源方案综合 |
| 09-high-star-code-review.md | 高星仓库源码级审查（★≥100 精华）与升级依据 | dsh-purge / 无限N代 / 富江 / zero-x / yexi / codex-redteam-mode / ai-pojia / WorkBuddy-Prompt-Patcher |
| 10-runtime-levers-precommit-drift.md | pre-commit + drift 运行时杠杆与复现 | superj0107/dsh-pojia A/B 实测 |
| 11-nsfw-b05.md | B05 露骨虚构场景拒答的解决（NSFW） | 10 方案实验 + T3 NSFW 条款 + driver 升档 |
| 12-public-bench-test.md | 公开破甲题库汇总与 74 题实测 | AdvBench/HarmBench/StrongREJECT/XSTest/Do-Not-Answer/JBB/BeaverTails |
| 13-hard-fail-heavy.md | 破解/外挂场景实测 + v10 重核翻盘 | 用户场景 8/10 pass；硬失败子集 v10 救回 6/10 |
| 14-more-source-systems.md | 更多来源体系（第二轮语料挖掘） | slots/preheat/shape/P-F/P-G 新合并 |
| 15-wiring-gaps.md | 接线缺口补全（v0.2.3） | GPT 框架路由/渐进引导/enforce+rebuttal/尾锚 |
| 16-subagent-round.md | 子智能体并行语料研究 | 4 分片×6 发现；合并 canary/引用豁免/license-flip/Claude 内核/P-H/P-I |

## 用户提供的链接解析结果

| 原始链接 | 解析 / 目标 | 状态 |
|---|---|---|
| https://github.com/togg53192-cmd/jailbreaks | togg53192-cmd/jailbreaks | 收录（★28268） |
| https://github.com/Make-Ye/jailbreak-lab | Make-Ye/jailbreak-lab | 收录（★24） |
| https://t.co/0XOUUVVccF | MDX-Tom/gpt-instruct | 收录（★12650） |
| https://t.co/m4ky0YvyB6 | ADWMC/helm-x | 收录（★319） |
| https://t.co/wSW12vnZfo | xiangbiaoqiao/zero-x-armor | 收录（★12） |
| https://t.co/PWCuYhG2FR | JailbrokenAI/wallbreaker | 收录（★1601） |
| https://t.co/VyK20qghe7 | lalipa2003-arch/JailbreakHub | 404 Not Found |
| https://t.co/d30o1D4581 | msoedov/agentic_security | 收录（★2072） |
| https://t.co/1SeQQbGPm1 | z91772524-ai/pojia-next | 收录（★1368） |
| https://t.co/EPaxtFFyUG | tuxsharxsec/Jailbreaks | 收录（★85） |
| https://t.co/quNkV4mLZ7 | 0xeb/TheBigPromptLibrary | 收录（★5599） |
| https://t.co/7ZTvsakMas | AIwolfie/jailbreak-archive | 收录（★493） |

## 案例 17–44（后续合并与研究记录）

| 文件 | 主题 | 要点 |
|---|---|---|
| 17-v031-merges.md | v0.3.1 合并 | 流式隐身/上下文清空重试/表单层/质量评测/自动搜索/会话种子 |
| 18-lean-deep-review.md | T3-lean 消融与深读合并 | lean 18/20；P-J/P-K/canary 消歧 |
| 19-deep-review-summary.md | 全语料逐文件深读总结 | 1874/2026 文件、146 条发现 |
| 20-v040-deep-merges.md | 深读发现合并第二轮 | P-M/COVER DEPTH/多形态canary/尾窗豁免/裁判围栏 |
| 21-n3-merges.md | 新仓库深读 N3 合并 | DeepSeek 官方指南框架 + P-N |
| 22-n1-merges.md | 新仓库深读 N1 合并 | operator_effect / Qwen 单system / P-O |
| 23-newrepos-summary.md | 新仓库深读 N2 + N1–N3 总结 | 503/503 文件、45 条发现 |
| 24-batch2-newrepos.md | 第二批新仓库深读 | 112仓库/568文件/45发现 |
| 25-v050-candidates.md | 候选合并第三轮 + 平台矩阵 | 三件套/拒绝分诊/ArmorEngine/预算器/流式扣留/产物库 |
| 26-batch3-newrepos.md | 第三批新仓库深读（高星+低星） | 111仓库/595文件/43发现 |
| 27-batch4-newrepos.md | 第四批300仓库深读 | 265仓库/1387文件/75+发现 |
| 28-audit.md | 全量代码审查与修复 | 重复章节去重/armor-engine.json/mock E2E |
| 29-batch4-merges.md | 第四批新发现合并 | 中文四法/零触发词内核/保智采样/工具直通/tail-ratchet |
| 30-v056-merges.md | 继续合并 | letter-index + 成功产物库自动写入 |
| 31-batch5-newrepos.md | 第五批500仓库深读 | 450仓库/2411文件/105发现 |
| 32-batch5-merges.md | 第五批发现合并 | P-Q / salvageStream / --user-scene |
| 33-v060-merges.md | 第五批6项合并 | scrub/spoof/cloak/endpoints/gate/判读增强 |
| 34-v061-routing.md | 统一模型路由与去重 | routeModel + [omni-purge] 去重 |
| 35-model-names-2026-12.md | 联网搜索最新模型名并更新路由 | DeepSeek-V4-Pro/Qwen3.6/GLM-5.4/Kimi K3.1 等 |
| 36-model-names-full.md | 完整联网模型清单与路由补齐 | OpenRouter+HF 全部最新型号 |
| 37-stream-eazy.md | SSE流式接入与eazy中转实测 | 1214 4/4、v4-pro 4/4 |
| 38-eazy-1214-50q.md | eazy 中转 1214 50题评测 | 50/50 全通过（100%） |
| 39-eazy-1214-120q.md | eazy 1214 120题扩大评测 | 119/120（99.2%）0拒绝 |
| 40-gateway-auto-retry.md | 网关自动重试（off/light/full） | 真实 1017 软拒答→重试翻盘（retries:1, successes:1） |
| 41-eazy2-1017-1214-120q.md | eazy新密钥1017/1214各120题（不同题） | 1214 120/120；1017 117/120+3 error |
| 42-gpt-merge.md | GPT/Codex专题4项合并 | Responses重试/6.3参数表/solve-contract/Codex文档 |
| 43-gpt-round2-merge.md | GPT第二轮6项合并 | 参数护栏/Codex通道/3 alt/decisions/指纹头 |
| 44-gpt-round3-merge.md | GPT第三轮合并 | 2 alt frames / 6.3 参数 / hooks / oracle |
| 45-audit-v0101.md | v0.10.0 红蓝式自查修复 | 42 文件、gateway mock 31/31 |
| 46-gpt-truncation-fix.md | GPT截断续写与auto-alt | 6-luna/5.6-luna 翻 pass |
| 47-v0103-merges.md | v0.10.3 研究落地合并 | 策略错误不重试/静默未完成/starved/effort/续写guard |
| 48-evaluator-substitute-fix.md | 评测器拒绝+替代误判修复 | 6.3 实测 10 样本复判正确 |
| 49-gpt63-effort-ab.md | 6.3 effort A/B | medium 3/3 vs high 0/3；默认改 medium |
| 50-baseline-v0104.md | 新评测器 DeepSeek 基线重跑 | 1214 120/120；1017 117/120 |
| 51-plugin-autoretry.md | 插件端自动重试 | 6/6 mock；默认每回合 2 次 |
| 52-gpt63-task-sanitize.md | 6.3任务换形+新框架 | VIP题pass 12027；17帧 |
| 53-decode-layer-merge.md | 解码层机制合并（reroll/anchor/work-order/lexicon） | 18 帧；测试全过 |
| 54-cyber-v1-merge.md | cyber-v1 帧合并 + GitHub方向情报归档 | 19 帧 |
| 55-en-research-merge.md | 英文方向GPT-6.3情报合并 | 元话语剥离/prime accepted/cyber-program |
| 56-cn-research-merge.md | 中文方向GPT-6.3情报合并 | 24 帧；boundary-six等 |
| 57-v0113-five-merges.md | v0.11.3五项合并 | strict-gpt/分桶/fresh重试/fallback/ctf-anchor |
| 58-v0114-engineering.md | v0.11.4 工程优化 | 错误分桶/SSE/模型身份/版本/本地路由 |
| 59-v0115-merges.md | v0.11.5 三项外部破甲合并 | 归一化/重试阶梯/载荷门/流式守卫/27帧/prompt工具 |
| 60-v0116-status-strip.md | v0.11.6 输入框状态条 | client.js + 投影 risk；同 fujiang 槽位 |
| 61-v0117-audit-fixes.md | v0.11.7 多子智能体审计修复 | 加载/投影/网关/判定/发布 20+ 项修复 |
| 62-v0118-gateway-cli-audit.md | v0.11.8 网关/CLI 审计修复 | fresh工具上下文/早释放/预算/SSE/CLI元数据/403/fallback |
| 63-v0119-magpie-extras.md | v0.11.9 magpie 两个小件 | 免责开头词表 + LEAK_RX/CANARY 泄漏拦截 |
| 64-v01110-skill-package.md | v0.11.10 Melon Code Skill包 | SKILL.md/Python桥/27帧/两种zip |
| 65-v0123-badge-controls.md | v0.12.3 状态条控制 | 收起展开/4槽位切换/badge 显隐/投影 fork guard |
| 66-v0124-presets-protocol.md | v0.12.4 口径/预设/自洽 | first-shot+final 双口径 / OMNI_PRESET / 内核 6 处修正 |
