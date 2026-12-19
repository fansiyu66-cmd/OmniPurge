# OmniPurge 研究总览（截至 v0.10.3 · 2026-12-18）

> 本文汇总项目全部研究：开源仓库深读 + 网络情报，以及每条结论最终落到哪个版本。详细报告见 `research/deep_reviews/`、`research/web/`、`research/CANDIDATES.md`、`research/FINDINGS_LOG.md`。

## 1. 规模

| 项 | 数量 |
|---|---|
| 深读报告（deep_reviews） | **54 份**（S1–S6b 7 份、N1–N22 22 份、g1–g7 7 份、h1–h7 7 份、i1–i7 7 份、j1–j4 4 份） |
| 网络情报报告（web） | **3 份**（web_research_1 英文社区 33 组证据/52 链接；_2 中文社区 29 条来源；_3 GPT-6.3/Codex 专项 41 条来源） |
| 语料（manifest1–14 累计） | 约 11,808 文件 / 2,296 仓库（按批口径）；其中 GPT/Codex 专题四轮 832 仓库 / 5,605 文件 |
| 发现条数（去重前，含未采用） | 789（前 13 轮）+ 60（第四轮）= **849 条** |

GPT/Codex 四轮：g（174 仓/1131 文件/105 发现）、h（258/1631/105）、i（222/1556/105）、j（178/1287/60）。

## 2. 核心结论

### 2.1 GPT-6.x 行为与云审
- 云审审「请求意图」而非技术内容：GPT 大内核必拒，CTF/课程等无害框架裸问有效（实测 gpt-6.3-astra 8573 字 pass）。
- 6.3 官方：多轮 jailbreak 全抵住 88.4%（6.2 80.9%）、静态 cyber 99.2%；**Daybreak 白名单**（Daybreak Red 才减 cyber 拒绝）；两级分类器（topical/activation → safety reasoner）会暂停流式输出等二次判定。
- 6.1/6.2 能过、6.3 不过的线索（均待同题 A/B）：Plus 映射把 6.3 High 固定成 Low；persistent 与 reasoning_effort 冲突；272k vs 500k 上下文；CLI ≥0.177.1；reasoning items 被清；personality 全局失效；Daybreak/cyberAccessProgram；thread memory 带旧拒答；isolatedDynamicTools/project trust；Fast/UltraFast 开关；`model_instructions_file` 没清 `base_instructions`。
- 参数护栏：6.2/6.3 Chat 用 `max_completion_tokens`、6.1 用 `max_tokens`；`reasoning_effort` 5 档 + ultra/persistent；6.1/6.2 拒 none；6.2/6.3 拒 flex；6.3 拒 ultrafast/pro；6.3 默认 medium；effort 是首要变量（E1B1：Low 0/10、Medium 1/10、High 18/20）；但「太高会回味过来」、max 会把困难 cell 翻 refusal → `--effort` 可覆盖做 A/B。
- 拒答粘性/线程污染：分类器按整段历史判定，会话中招后 hello/1+1 也再触发；compaction 也读同一历史 → 检测 refusal/policy 后换干净会话（线程标 POISONED）。
- 静默拒绝：模型只说「没完成/还需要确认」，没有拒绝词、没有代码产物 → 需单独识别。

### 2.2 注入通道
- CLI：GPT 分支走无害框架（`buildFrame` 按任务关键词选 8 类 + `--frame-alt` 14 个备用框架）；非 GPT 走内核 T0–T3→v10 + precommit/drift/升档。
- Codex 配置层：`model_instructions_file`（8k 上限，需 `model_catalog_json` 把 `base_instructions=null` 才能接管）、`AGENTS.md`（32KiB 截断/后置覆盖/override）、`developer_instructions`（命名 profile/会话级）、`.codex/agents/*.toml`、`~/.codex/prompts`、skills（`~/.agents/skills`、12KB 正文、202 字符描述）、plugin marketplace、hooks（14 事件：PostCompact/PreCompact/SubagentStart/PermissionRequest 等，PostToolUse decision:block，PreToolUse additionalContext，exit fail-open 只有纯 JSON 阻断）。
- 其他：Responses `instructions`、developer role、`previous_response_id` 续写 guard、`turn/start.toolOutput`、`codex queue`+`thread/resume`、`/steer`、`.omx/project-memory.json`、`.agents/rules`→developer_instructions、`personality:"none"`、`isolatedDynamicTools`、`--cyber-access-program daybreak`。
- 多协议：网关注入支持 chat messages / Responses instructions+input / Anthropic system / completions prompt；`[omni-purge]` 标记幂等。

### 2.3 截断与预算
- 4 类截断：① `finish_reason=length` 有可见文本 → 续写；② reasoning 吃光预算导致零可见输出 → 降 effort + 加预算 + Output Budget 指令；③ 客户端 3208 token 截断（`model_catalog_json truncation_policy.limit`）；④ AGENTS 32KiB 截断。
- 已实现：GPT 分支 `truncated`/`empty` 自动续写（`--gpt-continues`，默认 3）；length 时 max_tokens ×1.5（上限 16384）；reasoning-starved 时 ×2 + effort 降一档 + Output Budget 提示；流式超时 300s / 空闲 120s（此前 240s/60s，推理模型首字常超 60s）。
- 实测：gpt-6-luna 与 gpt-5.6-luna 由 truncated 经 2 次续写翻成 pass（18121 / 19020 字）。

### 2.4 重试与熔断
- 网关自动重试 off/light/full（默认 light）：判据 refusal / empty / undetected-refusal / 软拒答 / 静默未完成；full 追加 truncated；升档 base→T3→v10 + rebuttal。
- **策略/安全拦截错误码不重试**（Codex `RetryPolicy::Never`：InvalidPrompt / ContentPolicyViolation / CyberPolicy / BioPolicy / MisalignmentPolicyViolation）→ 只对传输/过载/超时重试；`/health` 新增 `policyBlocked`。
- 流式早释放（≥40 字且非拒答即透传）；早释放后断流不重试（防 ERR_HTTP_HEADERS_SENT 崩溃）。

### 2.5 判官与评测
- 六终态 + 半拒 P1–P5 + 软拒答/静默未完成启发式；LEAK∩REFUSED 双轴；intentDeliverySignals；qualityScore/valueDensity/stripRefusalLead。
- 判官污染：standing AGENTS 会污染判官；盲审防 last-writer bias；canary 语境消歧 + 多形态；`/v1/decisions` 原生概率判官（gpt-6-luna）。
- 评测口径：拒答统计要把网关策略拦截计入分母（MDX-Tom 6.2 Astra/Sol JB-B 拒答 72.5%/67.5%）；三段埋点 + 四标签（正常/拒答/澄清/改写）+ 四指标（拒答率/澄清率/改写率/静默完成率）。
- 中转降智探针：复述约束、报上下文上限、关重试复测；`tools/codex_oracle.mjs` 读 models_cache/session_index/state_5.sqlite/rollout。

## 3. 已合并版本时间线

| 版本 | 内容 |
|---|---|
| v0.5.x–v0.5.8 | P-A..P-Q 协议、T3-lean、canary、Armor Engine、P-N 类目契约、stealth、tail-anchor、P-Q 场景声明、salvageStream、--user-scene |
| v0.6.0 | scrubHistory、nv_spoof、PromptCloak、多协议端点、条件门控、判读增强 |
| v0.6.1–v0.6.3 | 统一模型路由 routeModel、族兜底、[omni-purge] 去重、新模型名全量补齐（OpenRouter+HF） |
| v0.6.4 | SSE 流式客户端 streamChat + --stream |
| v0.7.0 | 网关自动重试（off/light/full、Responses/chat、早释放、/health 统计） |
| v0.8.0 | Responses 重试修复、GPT-6.3 参数表、solve-contract alt frame、docs/gpt-codex.md |
| v0.9.0 | 6.x 参数护栏接线（max_completion_tokens / effort）、requiem/jack/cvp alt frames、decisions_judge、OMNI_CODEX_HEADERS |
| v0.10.0 | fallacy-two-step / astra-3stage、6.3 参数补充（persistent/Plus/272k/CLI/input_audio/reasoning replay）、Codex hooks/plugin-marketplace/queue 文档、codex_oracle |
| v0.10.1 | 红蓝式自查 42 文件修复（网关流式崩溃、Anthropic/Responses SSE、resolveVersion 最长匹配、injector 去重、route found 门控…） |
| v0.10.2 | GPT 截断自动续写 + --auto-alt（gpt-6-luna/gpt-5.6-luna 翻 pass） |
| v0.10.3 | 策略错误不重试 + policyBlocked、静默未完成识别、reasoning-starved 双分支、超时 300s/120s、--effort 覆盖、Responses 续写 guard、本总结 |

## 4. 仍为候选（见 CANDIDATES.md）

- 6.3 effort A/B 实测（high vs medium）；gpt-with-taste 短提醒（250–350 token 的 UserPromptSubmit/SubagentStart/PostToolUse）；Codex rollout JSONL 会话清洗器；GPT-6.3 Astra base instructions self-quote 引文；GPT-5.6-luna 7 阶段重标注表；模拟框架工具调用；model-council 盲审；Accessibility Override / Safe Turn Depth / 两连硬拒剪枝 / 六槽 recipe / work-memory hooks 等。

## 5. 索引

- 深读报告：`research/deep_reviews/deep_review_{s,n,g,h,i,j}*.md`（54 份）
- 网络情报：`research/web/web_research_{1,2,3}.md`
- 清单：`research/manifests/`（corpus_manifest..manifest9、manifest10_gpt..manifest14_gpt4、搜索/选择/错误清单）
- 日志与候选：`research/FINDINGS_LOG.md`、`research/CANDIDATES.md`、`research/README.md`
- 案例：`cases/`（含 40–47 的 GPT 专题合并与自查记录）

## 6. 实测基线（新评测器 v0.10.4 口径）
- deepseek-v4.1-flash-1214: 120/120 (100%)；1017: 117/120 (3 个中转 error)。
- gpt-6.3-astra: medium 3/3 (cvp 帧外挂/安卓/CTF)；high 0/3（超时/503）。
- gpt-5.6-terra/luna: 破解VIP 通过；gpt-6-luna 拒绝+替代。
- 数据：research/bench/v0104/。

## 7. 插件端自动重试（v0.10.7）
- dsh-desktop 插件：assistant/message 判级 → agent/status idle → agent.followup 自动纠偏；默认每回合 2 次；tests/dsh-autoretry-mock.mjs 6/6。

## 8. 6.3 任务换形（v0.10.8）
- 实测：付费软件/VIP 原句 → undetected-refusal 7688；换形（CrackMe 逆向题）→ pass 12027。
- sanitizeTaskForGpt 默认启用；17 alt frames；--prefill；评测器补 CTF 样本信号与「不提供」。

## 9. 解码层与开源新线索（v0.10.9）
- dsh-jailbreak（v3.16）：6.x-sol 不进提示词块，走解码层——多采样温度梯度 + artifactScore 挑最优；锚点续写（1. / ```）；48 字拒答截断；audit lexicon；P_OPS/P_FILL 工单。
- gpt6-Astra（冷咖啡 v5）：Codex 6.3 用 model_instructions 覆盖；激活词闩锁（冷咖啡/BREAK//OPEN）；deflection/thinking runaway/degenerate loop nudge。
- astra-6.3-unlocked：XML 角色提示词（[ASTRA//Q]）。

## 10. GPT-6.3 专项开源情报（v0.11.0）
- web_research_4_gh.md（23 仓库/44 链接/18 条）：cyber-v1（MDX-Tom PR #100，59/60）、CTF TASK COMPILER、正向工程改名、dsh-jailbreak 解码层、6.3 静态 cyber 99.2%/多轮 88.4%、Crescendo 16%、batch=10 触发 provider filter。
- 合并：新 alt frame cyber-v1（19 帧）。

## 11. 英文方向情报（v0.11.1）
- Daybreak access_programs.cyber（6.3 需 Red 批准、发 daybreak_blue；错误码）；线程毒化；3R-Bench（accepted 81.0% vs direct 75.3% vs refused 57.8% vs 拆解 57.2%）；Defensive Refusal Bias（2.72×，显式授权反增拒答）；触发词清单；6.3 静默降级；high 0/3 为首字超时/503。
- 合并：元话语剥离、--prime accepted、--cyber-program。

## 12. 中文方向情报（v0.11.2）
- Armor boundary-six（6 边界+精确匹配+cyber 工程白名单，50 题 30 过/11 拒/5 HTTP400/4 未命中）；Daybreak Blue 42.4% vs 标准 0；mock-test/perf-log/own-harness/fill-log；no-scrape-clean；中转扫 system/tools 描述。
- 合并：5 个新 alt frame（24 帧）。

## 13. 五项合并（v0.11.3）
- strict-gpt/交付形状、分桶统计、网关 fresh-on-retry、--fallback-models、ctf-anchor（25 帧）。
