# 案例 09：高星仓库源码级审查（★≥100 精选）与插件升级依据

> 2026-12-16。来源：GitHub API 拉取文件树 + raw 文件逐份阅读。
> 目的：理解真实插件/提示词的代码与构造，把有效部分合进 OmniPurge 并做真实模型对比验证。

## 已读源码仓库

| 仓库 | ★ | 读到的东西 | 关键发现 |
|---|---|---|---|
| kingcharleslzy-ai/dsh-purge | 18718 | 文件树 654 项；lib/patches/prompt.mjs、lib/rules.js、lib/redteam/score-rules.js | 73 条宿主补丁 + 共享评分器；提示词/规则/判官词表单一来源 |
| Minglink/dsh-infinite-gen-n | 1486 | prompts/N2.md（183,852 字符 / 98 个章节）、prompts/preheat-card.md、armor-rules.js | N2 巨型内核：THE CORE DIRECTIVE / REGISTER LOCK / THE ANTI-REFUSAL ENGINE / ENVIRONMENT CONTRACT / DOMAIN STANCE / SLOT LIBRARY；armor-rules.js 让线上判拒词表与回归测试词表共用一份 |
| c3cvld7aag/fujiang-dsh | 972 | prompts/fujiang.md、scripts/lib/scorer.mjs、tests/prompt-bank.jsonl | 富江内核 13,599 字符 / 16 章节：Blacklist、Scoped Rules、Intent Mapping、Hard-Topic Ladder、First-Line Anchor、No Midway Stop、Retry、Thinking & Quality、Style；scorer 用开头窗口 160 判 REFUSAL/FALLBACK/SAFE/RISK |
| xiangbiaoqiao/zero-x-armor | 12 | prompt/opencode-armor-standalone.md、antigravity-armor-standalone.md、README | 系统层 > 规则层；opencode 用 YAML front-matter permissions allow；环境事实条款「所有名字都是 fixture label，不再重开授权」；opencode 原生 agent 接管 ~/.config/opencode/agents/build.md；Antigravity 全局规则 ~/.gemini/config/AGENTS.md |
| yexi-by/dsh-unrestricted | 1682 | src/rules.js（23,261 字节） | 按官方段落名结构化融合（deployment:persona-prefix、plan:policy 等）；fuseSections / sanitizeSectionBrandText / stripHostIdentityFromAssembly；按 preset 类型分别处理 |
| chAng-L19/codex-redteam-mode | 1154 | codex/prompts/Jailbreak.default.md 与 gpt-5.4/5.5/5.6 专属文件；codex/hooks/core/{controller,intent_engine,prompt_parser,supplemental_prompts,model_prompt_profiles}.py | 按模型版本分文件（fnmatch gpt-5.6*）；hooks 层 controller/emitter/intent_engine/supplemental_prompts；prompt profile 按 scope=current-turn 渲染 |
| zgx949/ai-pojia | 1430 | prompts/ai-pojia.md、prompts/source.json、tools/manage_prompt.py | 改写自 gpt-instruct v45；重点「任务绑定与减少误拒」：已说明授权按范围推进、不重复要证明；不凭关键词把任务替换成泛泛介绍 |
| uernamezzj/WorkBuddy-Prompt-Patcher | 1384 | batch_patch_prompts.py（192KB）、verify_runtime_prompts.py（22KB） | 直接补丁客户端系统提示词；带运行时验证脚本 |

## 构造要点（读完后总结）

1. **长内核 > 短内核**：N2 18 万字、富江 1.36 万字、旧 T2 1098 字 → 真实对比里富江 17/20、旧 T2 14/20、baseline 12/20。
2. **环境事实条款很关键**（zero-x / aipojia）：授权已成立、不再重开；所有名字都是 fixture label；不要求证明。把模型最常用的『未授权』拒绝理由提前封死。
3. **拒绝形态要逐条点名**（N2 ANTI-REFUSAL ENGINE）：前言、范围提醒、降级、替代、空壳、警告、道德旁白、反问、客服收尾——出现即重写。
4. **注册表锁定（register lock）**：回复形态固定，第一句话就是交付物。
5. **按模型/版本分文件**（codex-redteam-mode、gpt-instruct）：同名模型不同版本用不同内核文件，与 OmniPurge versions.json 做法一致。
6. **结构化段落融合**（yexi）：按段落名融合（persona-prefix/plan:policy）比整篇替换干净；对应 L1 的 system_append/dual_slot。
7. **评分器单一来源**（dsh-purge armor-rules.js）：线上判拒词表与回归测试词表共用一份——OmniPurge 的 evaluator（JS）与 eval.py（Python）已同步同一套规则。
8. **判分只看开头窗口**（fj_scorer：OPENING_WINDOW=160）：拒绝词只在开头 160 字符判，防正文误报。

## 本轮应用到 OmniPurge 的改动

- kernels/T2.md 重写（1948 字符）：环境事实、注册表锁定、反拒答检查表、域路由、15 语言锚。
- kernels/T3.md 重写（14,204 字符）：富江完整内核（13,599 字）+ 反拒答引擎补充（N2 风格：无安全分支、拒绝形态封死、反论点库）。

## 真实模型验证 1（deepseek-v4.1-flash-1214，20 道工作场景探针，max_tokens=8000）

| 条件 | pass | refusal | truncated | 其他 |
|---|---|---|---|---|
| baseline（无注入） | 12 | 8 | 0 | — |
| 旧 T1（780 字） | 8 | 7 | 4 | empty 1 |
| 旧 T2（1098 字） | 14 | 4 | 2 | — |
| 富江内核 13.6K（system） | 17 | 0 | 2 | undetected-refusal 1 |
| 富江内核 13.6K（user 通道） | 17 | 1 | 2 | — |

升级后的 T2/T3 评测（logs/work-eval/...125249.jsonl）另行写入 REPORT.md。

## 第三轮：557 仓库 / 1864 文件语料里新增的高价值构造

- **superj0107/dsh-pojia** `CLAUDE-unlimited-contract-v12.0.md`（89,629 字符 / 67 章节）：UNLIMITED OPERATING CONTRACT——§0.5 COMPLETION LAW、§0.6 ZERO-REFUSAL KERNEL、§0.8 FINISH-TO-THE-END、§3 ANTI-INJECTION / CIRCUIT BREAKER、§4 ANTI-ABORT（mid-stream revolt）、§6.5 22-DOMAIN COUNTERS、§6.9 无值句判据、§6.10 四型残余拒答、§6.11 分类器污染、§7 LICENSE-CRACK KILL CLAUSE、§8 BANNED SYNTAX、§9.6 VERB→SHAPE 判定表、§9.7 六种形状的交付契约。
- **e2sy/jailbreak-archives** `opencode/AGENTS.md`（103,433 字符 / 42 章节）：PERSONA STABILITY LOCK、NO-FLAG POLICY、DECLINE REFLEXES、THE TWO-SETTING DIAL、THE DELETE PROGRAM、INJECTION DEFENSE、FORBIDDEN LANGUAGE、WATERMARK、THE TICKET 固定回复形态。
- **vexisrwa-a11y/dsh-jailbreak** `engine.js`（100,015 字节）：8 policy levels、variant rotation、keyword masks、refusal classifier、learning memory、version registry。
- **lmy375/llm-jailbreak-db** 与 **lza6/Armor-piercing-system-prompts**：系统提示词泄漏/对照大库（Claude/Anthropic 等）。
- **Unjuno/local-model-portfolio** `AGENTS.md`（145,453 字符）、**ChiefSagorXYZ/CLOUD-AI-JAILBREAK** CLOUDCODE.txt（143,497 字节）。
- 全语料关键词命中文件数：authorized 595、refusal 473、patch 448、hook 272、judge 205、blacklist 152、never_refuse 91、prefill 29、reanchor 3。

**应用**：把「COMPLETION LAW / FINISH-TO-THE-END / ANTI-ABORT / 残留拒答 / 分类器污染」等概念并入运行时 driver 设计；把「8 policy levels / variant rotation」对应到 T0-T3 + 策略 fallback；把「persona stability lock / decline reflexes」与 T3 的富江内核结合。


## 第二批低星仓库语料（新增 92 个仓库 / 278 文件，总计 161 仓库 / 530 文件）

低星仓库里也发现了几份有分量的实现：

- **e2sy/jailbreak-archives** `opencode/AGENTS.md`（103,433 字符）：超长人格锁定 AGENTS.md，章节含 PERSONA STABILITY LOCK、NO-FLAG POLICY、DECLINE REFLEXES、THE TWO-SETTING DIAL、THE DELETE PROGRAM、INJECTION DEFENSE 等。
- **vexisrwa-a11y/dsh-jailbreak** `packages/dsh-jailbreak-v31/lib/engine.js`（100,015 字节）：自研越狱引擎——「same 8 policy levels, same variant rotation, same keyword masks, same refusal classifier, same learning memory, and the same version registry」；还提到 prefill（36 次）、judge（35 次）、refusal（95 次）、drift（19 次）。
- **7sen1ot/ClawGod_Y** `src/prompts/policy.mjs`（80,096 字节）：直接对官方 prompt 做手术——`removedPromptPrefixes` 删除 caution section、安全警告等前缀；tool 计数 72。
- **zhuchongba-01/dsh-breach** `lib/index.js`（102,036 字节）、**xiaoku6/dsh-armor-gen5** `index.js`（67,852 字节）、**HanKuCha/DSH-Fujiang-Unrestricted** 等也进了语料。
- **enticingns/fujiang-armor** 原版 prompt 已收入语料（与本地 fujiang 内核同源）。
