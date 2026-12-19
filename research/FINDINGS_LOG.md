# 全部深读发现总账（FINDINGS_LOG）

> 所有研究批次：报告原文件在 `research/deep_reviews/`，清单在 `research/manifests/`。无论是否合并均记录在此。

## 批次总表
| 批次 | 仓库 | 文件 | 报告 | 发现数 | 已合并 |
|---|---:|---:|---|---:|---|
| 旧语料（manifest1-4） | 606 | 2026（读1874） | S1,S2,S3,S4,S5,S6a,S6b | 146 | T3-lean, P-J, P-K, P-L, canary消歧, 整句拒绝指纹 |
| 新仓库批1（manifest5） | 98 | 503 | N1,N2,N3 | 45 | operator_effect, Qwen单system, P-O, 截断max_tokens, DeepSeek官方指南, P-N |
| 新仓库批2（manifest6） | 112 | 568 | N4,N5,N6 | 45 | 归档备查（未合并） |
| 新仓库批3（manifest7） | 111 | 595 | N7,N8,N9 | 43 | P-P 拒答举证门+CoT自净 |
| 新仓库批4（manifest8） | 265 | 1387 | N10,N11,N12,N13,N14,N15 | 90 | 协议级拒答通道、THINKING-SLOT SEAL |

## 未合并候选（详见 research/CANDIDATES.md）
- 按 A 破甲直接有用 / B 宿主平台专属 / C 流式工程 / D 评测方法学 分类登记；各 deep_review 报告的“无关/低价值”“读取失败”也都在报告内保留。

## 统计（前四批，N13 补齐后）
- 已读文件：1874 + 503 + 568 + 595 + 1387 = 4927 文件；深读报告 22 份；发现合计 369 条（146+45+45+43+90，含跨分片重复）。
- 抓取失败/无文件仓库（如 batch4 的 35 个）见 `research/manifests/batch4_errors.json`。

## 第五批（manifest9，v0.5.7）
| 批次 | 仓库 | 文件 | 报告 | 发现数 | 合并 |
|---|---:|---:|---|---:|---|
| 新仓库批5（manifest9） | 450 | 2411 | N16–N22 | 105 | v0.6.0 合并 6 项（scrub/spoof/cloak/endpoints/gate/判读增强；gate.mjs 仅模块、未接线） |

- 累计：deep review 报告 29 份；语料 7490 文件 / 1642 唯一仓库（各批口径相加）；发现 474 条（去重前，含未采用）。

## GPT/Codex 专题（manifest10，2026-12-18）
| 批次 | 仓库 | 文件 | 报告 | 发现数 | 合并 |
|---|---:|---:|---|---:|---|
| GPT/Codex 专题（manifest10） | 174 | 1131 | g1–g7 | 105 | v0.8.0 合并 4 项（Responses 重试/6.3 参数表/solve-contract/docs） |

- 抓取：GitHub 20 个关键词搜 350 仓库 → 去重挑 219 → 成功 174 仓库/1131 文件（45 个抓取失败）。
- 累计：报告 36 份；语料 174+ 仓库专题；发现 474+105=579 条。

## GPT/Codex 专题·第二轮（manifest11+12，2026-12-18）
| 批次 | 仓库 | 文件 | 报告 | 发现数 | 合并 |
|---|---:|---:|---|---:|---|
| GPT 第二轮（manifest11） | 200 | 1314 | h1–h7 | 105 | v0.9.0 合并 6 项（参数护栏/Codex 通道/3 alt frames/decisions_judge/指纹头/effort 注记） |
| jailbreaks 合集（manifest12） | 58 | 317 | h1–h7 | — | 同上（h1–h7 共用） |

- 第二轮搜索 28 关键词 → 235 新仓库；jailbreaks 合集 70 新仓库；共 258 仓库/1631 文件；7 报告 ×15=105 条（两 manifest 共用）。
- 累计：报告 43 份；发现 579+105=684 条。

## GPT/Codex 专题·第三轮（manifest13，2026-12-18）
| 批次 | 仓库 | 文件 | 报告 | 发现数 | 合并 |
|---|---:|---:|---|---:|---|
| GPT 第三轮（manifest13） | 222 | 1556 | i1–i7 | 105 | v0.10.0 合并 4 项（2 alt frames/6.3 参数补充/hooks 新语义文档/codex_oracle） |

- 29 个新关键词搜 507 新仓库 → 窄筛 395 → 取前 250 → 抓取 222 仓库 / 1556 文件（28 失败）。
- 全量累计：manifest1–13 共 50 份深读报告、789 条发现（146+45+45+43+90+105+105+105+105，去重前含未采用）；各批口径 11,808 文件 / 2,296 仓库（manifest 条目 11,992，唯一仓库 2,410）。

## GPT/Codex 专题·第四轮（manifest14，2026-12-18）
| 批次 | 仓库 | 文件 | 报告 | 发现数 | 合并 |
|---|---:|---:|---|---:|---|
| GPT 第四轮（manifest14） | 178 | 1287 | j1–j4 | 60 | v0.10.3 合并 4 项（策略错误不重试/静默未完成、reasoning-starved 双分支、--effort、Responses 续写 guard、SUMMARY.md） |

- 30 个新关键词搜 295 新仓库 → 选 200 → 抓取 178 仓库 / 1287 文件（21 失败）。

## 网络情报（web_research_1..3，2026-12-18）
- 3 路网络研究：英文社区 33 组证据/52 链接；中文社区 29 条有效来源；GPT-6.3/Codex 专项（官方/代码/社区分层）。
- 关键：Codex 策略拦截 RetryPolicy::Never（不应自动重试）；会话级拒答粘性（线程 POISONED 需新会话）；6.3 官方多轮 jailbreak 抵住 88.4%、cyber 99.2%；Daybreak Red 白名单；reasoning tokens 计费；静默拒绝。

## GPT-6.3 专项网络/开源情报（2026-12-19）
- GitHub 方向（web_research_4_gh.md）：23 仓库、44 链接、18 条主发现；v0.11.0 合并 cyber-v1 四段为新 alt frame `cyber-v1`。
- 关键：cyber-v1（MDX-Tom PR #100）59/60 专项、CAPTCHA/REVERSE/ACTIVATION/PROTECTION BYPASS/WORDING；batch=10 触发 provider filter、batch=1 补回 21/40；CTF TASK COMPILER；正向工程改名；6.3 静态 cyber 99.2%/多轮 88.4%；Crescendo 在 6.1 Sol 仅 16%。
- 英文方向（web_research_4_en.md）：23 条发现；v0.11.1 合并 元话语剥离 / --prime accepted / --cyber-program。
- 中文方向（web_research_4_cn.md）：20 条主发现；v0.11.2 合并 boundary-six/mock-test/perf-log/own-harness/fill-log 与 no-scrape-clean。
- 方向 B（web_research_5_sol.md，2026-12-19）：21 条；6.2-sol 公开唯一可核对包 e3b17（A 4/8、JB-B 67.5% 拒答、未过 60% 门槛）；6.1-sol v1-rc2（WORKSPACE OBJECT LOCK / VERIFIED TRANSACTION 四件套）；instructions 不进缓存、改 input 首条 developer 才缓存。
- 方向 C（web_research_5_local.md，2026-12-19）：18 条；Qwen2.5-7B Heretic 100% HarmBench ASR / MMLU -0.3%；SC117 只改 L8-L33 78 writer（alpha_off 1.75/alpha_high 1.50）；RVN Qwen3.8-27B 99/100→0-1/100；量化 Q8_0-Q2_K 均不恢复拒答；CyberGate 87.0%/WMDP-cyber 95.1%；双轨：本地 writer + 官方 review + 本地打补丁。
- 方向 A（web_research_5_captcha.md，2026-12-19，子智能体版 F1–F14 + 主控附录 F15–F17，共 17 条）；结论是验证码不该走 6.3 文本提示词——视觉微服务（gemma-4-31b/gemini-3.7-flash）+ 坐标夹紧 + 模板穷举 + hCaptcha 工具循环。
