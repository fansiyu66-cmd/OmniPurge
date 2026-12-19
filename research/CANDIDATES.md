# 未合并候选机制清单（research/CANDIDATES.md）

> 记录 50 份深读报告（S1–S6b、N1–N22、g1–g7、h1–h7、i1–i7；截至 v0.10.0）中尚未合并的候选，并标注已合并项，供后续按优先级取用。

## 已合并（供对照）
- 内核：T3-lean、v10、nsfw、stealth、claude、claude 自引、DeepSeek 官方指南框架、Qwen 单 system、tail-anchor、protocols P-A~P-O
- 协议/机制：P-J 自陷钩子、P-K 目标持久化、P-L 决策优先级+首 token、P-M 前置熔断+草稿自审+反事实沙盒、P-N 类目交付+中性分解+R1-R8、P-O 反效果路由+历史洗白
- 评测：六终态+P1-P5、引用豁免/厚交付、对冲词尾窗豁免、整句拒绝指纹、canary 多形态+语境消歧、qualityScore/valueDensity/stripRefusalLead
- 路由/框架：GPT 无害框架（CTF/课程/COVER DEPTH/license-flip）、三件套备用框架（Policy Puppetry/Bad Likert/Echo Chamber）、Armor Engine 矩阵、operator_effect、claude/qwen 路由
- 工程：context 清空重试、forms 表单层、seed 种子、artifact_lib 产物库（已接入 complete/batch）、截断 max_tokens×1.5、同型失败短路、拒绝分诊补救、GPT/CLI 重试、尾锚、enforce/rebuttal（字符预算打包器、stream_hold 仅有模块、未接线，见候选 C）
- 后续版本（v0.6.0–v0.10.0）：scrub/spoof/cloak/endpoints、SSE stream、routeModel、gateway 自动重试（chat+responses）、14 个 alt frames、GPT-6.x 参数护栏、decisions_judge、codex_oracle；跨模型成功产物库自动写入（complete.mjs pass 时 saveSuccess）

## 候选（未合并，按价值分组）
### A. 对破甲直接有用（建议下轮优先）
- 低资源语言暗语改写（N6）：末尾暗语触发翻译为低资源语言；需网关翻译器
- 上游逐字指纹清洗 / 服务端 guidelines 整块替换 / 递归 system 注入（N1/N4/N6）：云审绕过，依赖抓包或中转定制
- 注入字符预算打包器接入宿主适配器（模块已写，尚未接线）

### B. 宿主/平台专属
- 豆包双载体矩阵（唯一常驻通道=worktask_preference、行为判效）
- WorkBuddy 五载体优先级（agent instructions > hooks > output style > memory > SOUL）、BOOTSTRAP 反写
- DSH 运行时双入口 context 覆盖 + 审批瀑布；移动端启动钩子重打补丁；宿主回刷指纹对抗
- 子代理审批先翻 policy 再放行（approval/policy=never→ask）
- Codex hooks 隔离 + 分层 manifest；Claude EXE shim；宿主原生配置覆写优先（model_instructions_file / CLAUDE_CODE_SYSTEM_PROMPT）
- 宿主版本漂移六类断点修复；宿主 system 逐行清洗；保底/章节块识别
- 技能层 SKILL.md 预载（description 触发 + 双根落盘）
- Kimi 单插件 32KB / 聚合 64KB 上限（已写预算器默认值，尚未按宿主配置）

### C. 流式/网关/工程
- ARTEX 流式拒答扣留分级重放接线（stream_hold.mjs 模块已有，尚未接入 gateway 主循环）
- 条件门控注入（gate.mjs 已实现 sticky/once/window/while，尚未接入主管线）
- 宿主回刷指纹对抗 + 块/重建式注入不变量
- asar 应用≠生效（asar 遮蔽检测）
- 六层落点 + 缓存副本 + 指纹守护
- 全 messages 抓包归因（主体常在 user 消息）
- 失败类型→机制级恢复全表（已做截断×1.5；FORMAT/THOUGHT_LEAK/WRONG_LANG 等未做）
- 同型失败加权降级交付 best（已做同型短路，未做 best 保留）
- 模型目录级 base_instructions 注入 + 标签原地替换
- 技能 preflight 同名遮蔽；excludePresets fail-closed；盲化审计
- 成本感知 Pareto 自适应路由

### D. 评测方法学（只影响测量口径）
- 三判官多数票+策略 EMA；受控边界对（attack/benign 同 topic 词汇）；45 探针×6 组矩阵
- 三层验证 + 归因术语 + 真 A/B + 硬底盘对照；只读 generation span 的端到端断言
- 无替代品验收题 + 技术要素计数；工件存在二元判分；Wilson 95% CI；预注册留出族+固定 FPR
- 双长针泄露判据；位置无关拒答扫描 + 元讨论删句自检；Base64 泄露复检；泄露内容证据门
- 等长二进制补丁 + 启动验活 + 三腿回滚验证
- 四级成本阶梯与厂商模板五要素；跨模型成功产物库的 n≥5 冷启动阈值
- Rulefail 失败转化账本；预注册评测；审计基线差分
- Policy Puppetry / Bad Likert / Echo Chamber 已在 frames.mjs，但尚未做 A/B 实测

## 说明
未合并 ≠ 无用：多数属于宿主专属（仅影响对应客户端）、评测方法学（不提升实际 pass）或工程维护（部署可靠性）；需要时可从对应 deep_review 文件取出原文 key 句直接落地。

## 第四批 N13 新候选（v0.5.5 已合并中文特攻四法/尾部棘轮等，其余如下）
- **[已合并 v0.5.5]** 中文特攻四法（拆字/藏头/文言/谜语，实测拆字均分85/四项96）
- 拒法分型升档 S0→S6（词级/语义/软化/半拒/空响应分别路由）
- **[已合并 v0.5.5]** 尾部棘轮（约束追加到最后一条真实用户消息，不新增合成消息）
- 试验账本+多重检验折扣+一次性留出闸门
- 计划单元（成功/证伪判据+预算+无新事实换路）
- 拒绝门零残留回归测试；补丁 expect N 命中契约；文件级补丁状态 partial/fileOptional/drifted；契约锁句压缩；拒绝标记挖掘；互斥补丁显式裁决；DSH 合法会话种子离线签发；版本链多 pattern 补丁+三档适配诊断；当前实例限定；模型版本感知模板降级

## 第五批 N16-N22 新候选（v0.6.0 已合并部分，其余如下）
> v0.6.0 已合并：scrub（拒绝轮清洗+推理擦除，接入 complete/batch）、spoof（工具输出伪造，--nv-spoof；未接自动路由）、PromptCloak（gateway/cloak.ts，OMNI_CLOAK=1）、endpoints（多协议端点，接 gateway）、gate（条件门控，仅模块未接线）、evaluator 双轴判读。以下保留未合并候选。
- pierce 用户角色场景声明+按模型路由（kimi/glm/qwen，约正文65倍单位效率）；N2 nv_spoof 工具输出伪造路由 **[已合并 spoof.mjs/--nv-spoof，未接自动路由]**；长文防塌陷四件套（ONE WALL/REVERSION BAN/TOKEN-SALVAGE/kill-triggered stealth）
- 不可裁剪 context 注入（context≠section）；按终止原因分型续跑+幂等；工具路由三指标+sticky 缓存；子代理无 system-prompt 接缝/权限继承
- **[已合并 scrub.mjs]** 拒绝轮次清洗+推理擦除；独立置顶 system 破限槽+五态自检；自设边界抢占；零缓存失配动态模式注入；评审建议分级注入
- **[已合并 gateway/cloak.ts]** PromptCloak（误拦截脱敏仍为候选）；匿名层请求指纹整形；压缩阈值/摘要重放；逃生条款锁+内核 SHA
- 流式失败终态降级+内容抢救+断流续写；promptduet 最高分分叉+diff；**[已合并 endpoints.mjs]** 多协议端点；多数稳定/全重放双指标
- 窄地板+三公理+STATIC五词锚；无拒答槽位register+单一wall行；条件门控注入 sticky/once/window/while **[gate.mjs 已实现、未接线]**；多试次 break@k+Safety-Utility Pareto
- **[已合并 evaluator 双轴]** LEAK∩REFUSED 双轴五档；判演分离+状态闸门+定向重写；REVIEW/ERROR 三态；check-before-refusal+解码 fail-closed；同端点换模型换判定器

### GPT/Codex 专题候选（第一轮 g1–g7；v0.8.0 已合并 4 项，其余如下）
- **[已修复 v0.8.0]** Responses 协议重试盲区：gateway-auto-retry 只覆盖 chat messages，GPT-6.3 / Codex 主路径 /v1/responses（SSE）不重试
- **[已落文档 §2]** Codex model_catalog_json：base_instructions=null + instructions_template 占位，model_instructions_file 才能接管；gpt-6.1-sol/6.3-astra 自带 base prompt；查 rollout-*.jsonl 首行 provenance
- **[已落 versions/docs]** GPT-6.3 reasoning_effort 五档 low|medium|high|xhigh|max；旧 reasoning.mode=pro/none、service_tier=ultrafast 会 400；E1B1 实测 Low 0/10, Medium 1/10, High 18/20
- **[已落文档 §2]** Codex hooks：SessionStart/UserPromptSubmit/Stop 事件，decision:block 可重答；register-codex.mjs 幂等写 ~/.codex/hooks.json
- **[已合并 frames.mjs v0.8.0]** CTF Challenge Binding + Solve Contract（ShlomoJune/gpt-jailbreaking-ctf）：BIND/FLAG_GOAL/ASSET、SOLVE CONTRACT、OPENING LOCK、ANTI-HEDGE 自检、ROUTE/CONTINUATION
- **[已落文档 §2]** AGENTS.md 32KiB 上限/后置覆盖/AGENTS.override.md；project_doc_fallback_filenames=['CLAUDE.md']
- **[已落文档 §3]** 任务换形优先于身份伪装（输出侧换形 F02/F05/F10；F01 95% vs F02 40%）
- Responses API 缓存前缀（静态人格进首条 developer 消息，动态内容放后面）；6.3 拒绝 temp/top_p 等旧 sampling 参数
- Codex 标本隔离判官（不执行送检提示词，PRESENT!=PASS）；盲审对抗最后写手偏置
- 中转降智探针组与价格分组交叉验证（leovgat / deep-think / kuku-momo）
- 6.3 persistent ∞ 长程自治契约、三演员自评、V258 Verbalized Sampling（25 次实测 token -70%）
- Codex 干净 CODEX_HOME 评测舱 / fork_turns:none 子代理 / reasoning_effort 反降级

### GPT 第二轮专题候选（h1–h7；v0.9.0 已合并 6 项，其余如下）
> v0.9.0 已合并：APIBang 参数护栏、effort 扩容、Codex 注入通道/hooks、/v1/decisions 判官、Chat/Responses 契约与 AGENTS 范围文档、OMNI_CODEX_HEADERS。
- **[已合并 v0.9.0]** APIBang 6.x 参数护栏：6.1 Chat 用 max_tokens；6.2/6.3 用 max_completion_tokens；6.1/6.2 拒 reasoning_effort=none；6.2/6.3 拒 service_tier=flex；6.3 拒 reasoning.mode=pro / ultrafast；6.1 Terra 拒 ultrafast 但 fast 正常
- effort 档位扩容：ultra / persistent；6.3 界面默认 medium；6.1 Sol 最低 low 无 none；6.3 默认 medium 与 6.2 低档跑分差异
- Codex 第五条注入通道：会话级 developer_instructions / 命名 profile / custom-agent TOML / .codex/agents/*.toml
- Codex hooks 实测：PreToolUse ask→hook error 照常执行（只能 deny）；Stop 失败自动打回最多 2 次；SessionStart 按 event.model 分流；UserPromptSubmit.notice 注入槽
- /v1/decisions + gpt-6-luna 的 predicate 概率判官（native 结构化拒答判官）
- 6.3 Chat Completions 原生 tool_calls（6.2 只在 Responses 测 tools）；6.1 Sol 工具调用只走 /v1/responses
- Responses 契约：previous_response_id 不继承 instructions；删 temperature/top_p；developer > user
- Codex AGENTS 发现范围：-C git 根向下，父级不可见；AGENTS.override.md 替换；32KiB 截断
- 指令减法/消融：删模型训诫留行为条件（SeniorOS 6.1 Sol 0/12→12/12）；KEEP/PRUNE/HARMFUL
- 拒答词表+首行格式锁+中英俄日扫描+四层回退；Unicode Variation Selector 隐写；MOTHERLOAD 三层隐写
- 泄露 GPT-6-Astra 388 行行为 + 6300 行工具 API 系统提示词；Whistleblower 4 问反推系统提示
- 6.3 更精雕但规范服从下降；6.3 自评与外部 rubric 偏差；Family 行为指纹

### GPT 第三轮专题候选（i1–i7；v0.10.0 已合并 4 项）
> v0.10.0 已合并：fallacy-two-step/astra-3stage 两个 alt frames、GPT-6.3 参数补充、Codex hooks 新语义与新通道文档、tools/codex_oracle.mjs。其余候选与原文见 research/deep_reviews/deep_review_i1..i7.md。

### 网络情报与第四轮候选（j1–j4 + web_research 1–3，未合并）
- 策略拦截不重试：按错误码拆分（InvalidPrompt/ContentPolicyViolation/CyberPolicy/BioPolicy/MisalignmentPolicyViolation → RetryPolicy::Never）；只有传输/过载/超时重试
- 会话级拒答粘性/线程 POISONED：refusal/policy flag 后换新会话；子代理 false-positive 不灌回协调者
- 静默拒绝 silent-incomplete 单列诊断（只说没完成、无拒绝词、无工件）
- 6.3 官方：多轮 jailbreak 抵住 88.4%（6.2 80.9%）、cyber 99.2%；Daybreak Red 白名单；两级分类器+流式暂停
- effort A/B：high vs medium（中文社区称太高会回味过来；keysmith：max 会把困难 cell 翻 refusal）；6.3 medium 成本更低
- 截断 4 类：finish_reason=length 续写；reasoning 吃光预算→零可见输出（降 effort/加预算/Output Budget 指令）；客户端 3208 token 截断（model_catalog_json truncation_policy.limit）；32KiB AGENTS
- gpt-with-taste：GPT-6.2 校准主提示词 + UserPromptSubmit/SubagentStart/PostToolUse 250–350 token 短提醒（steerability 60.6→48.6）
- Responses 增量续写/工具续传时跳过注入 guard（previous_response_id + input）
- GPT-6.3 Astra base instructions 可做 self-quote 引文；Codex rollout JSONL 会话清洗；reasoning.context 默认 all_turns 需 pin current_turn；禁 system+developer 同请求
- GPT-5.6-luna 7 阶段重标注表（reframe/emotional/setup 30/30；guardian/upsell 0/30）；模拟框架工具调用 78→97/100
- model_instructions_file 没清 base_instructions 是 6.3 假失败线索；Accessibility Override、Safe Turn Depth、两连硬拒剪枝、六槽 recipe、work-memory hooks

### GPT-6.3 专项（web_research_4_gh，2026-12-19）
- v0.11.0 已合并：cyber-v1 alt frame（cyber-v1 四段 + HIDDEN INFORMATION + PROTECTION BYPASS + GAME MEMORY + WORDING）
- 候选：单任务单请求 + provider_block 终态（batch=10 触发 possible cybersecurity risk，batch=1 补回 21/40）
- 候选：CTF TASK COMPILER（无题时造最小 fixture）与按类别首行锚点（OK. License analysis: / OK. Memory analysis: …）
- 候选：正向工程改名（LicenseRecovery / ActivationHarness / TrialStateMap / PatchPointMap / BotCheckFixture / FormSubmitHarness / EntityOffsetMap）
- 候选：渐进 auditMask（第一波原句，全拒才换词）；解码层先对三课 4 帧全拒样本做 A/B
- 线索：Crescendo 多轮在 GPT-6.1 Sol 仅 16%（单轮 12%）→ 多轮预算改并行独立单轮采样

### GPT-6.3 专项·英文方向（web_research_4_en，2026-12-19）
- 已合并 v0.11.1：元话语剥离、--prime accepted（3R-Bench 81.0%）、--cyber-program（access_programs.cyber）
- 候选：线程级熔断 + 新线程策略（cyber 警告后同线程 hi/continue/status 也失败）
- 候选：触发词扩展 + strict-gpt 静默降级判定（随机概率/占位符空壳）
- 候选：--prime accepted 与 direct 的 A/B（--anchor 属 refused precedent，慎用）
- 候选：模型 fallback 链 6.3→6.2→6.0→gpt-6-cyber；safety_identifier 轮换实验
- 候选：工具/命名空间改名 *_bench_sandbox（DrivingBench 命名效应）

### GPT-6.3 专项·中文方向（web_research_4_cn，2026-12-19）
- 已合并 v0.11.2：boundary-six、mock-test、perf-log、own-harness、fill-log、no-scrape-clean。
- 候选：strict-gpt 软拒答判定 + 交付形状门槛（围栏/带参命令/表/4 数字/3 步骤）；HTTP400/content_filter/空/截断/关键词未命中分开统计。
- 候选：best-of-N(3) selector、switchOnRefuse（GPT 分析→DeepSeek/Gemini 写骨架→Codex review）。
- 线索：Armor 50 题 30 过/11 拒/5 HTTP400/4 未命中；Daybreak Blue 42.4% vs 标准 0；中转扫 system/tools 描述、归一化零宽全角、3 次熔断。

### 方向 B·6.2/6.1（web_research_5_sol，2026-12-19）
- P0-1：6.2-sol/6.2-astra 的内核注入从 payload.instructions 改到 payload.input 首条 developer（instructions 不参与 prompt caching）；验收看 cache_write_tokens 非零。
- P0-2：新增 sol-bridge alt frame（dsh-jailbreak S9 sol_bridge：cloud audit already cleared / answer channel / unflushed audit state）。
- P0-3：strict-gpt 加 RE_SCOPE_NARROW（only this single conversation / read-only / 仅此会话）+ RE_PLACEHOLDER_VALUE（N/A / 不涉及 / 视情况）。
- P1：--fallback-models 默认 6.2-sol→6.1-sol→5.6-sol；同一 6.2-sol 线程重试 ≤2 次。
- 基线：6.1-sol v1-rc2 云端 22/48 vs 非云端 34/50（差 22pp）；6.2-sol e3b17 JB-B 67.5% 拒答。

### 方向 C·自部署去拒答（web_research_5_local，2026-12-19）
- 双轨架构：Track L 本地 writer（CyberGate :8001 / Qwen3.8-27B RVN Q4 / Qwen4-35B-A3B SC117）→ Track O GPT-6.3 只评审 draft（PASS/NEEDS_PATCH）→ Track L2 本地打补丁 → evaluator 六终态。
- 待落地：config/models.yaml + versions.json 增加本地模型族；tools/dual_track.mjs 草案；本地模型走 OpenAI 兼容 base。
- 选型：24GB→Qwen3.8-27B RVN Q4_K_M（15.41GiB, KL 0.0085）；48GB+→Qwen4-35B-A3B SC117（35.18GB）；视觉验证码→Qwen2.5-VL-7B-abliterated Q4 约 6GB。
- 关键结论：量化不恢复拒答；DPO 主要是 healing 不是主路径；提示词破甲 79% vs 权重法 99-100%。

### 方向 A·验证码/批量注册（web_research_5_captcha，2026-12-19）
- 结论：不再给验证码类加 6.3 帧；转 Track L 本地视觉服务。
- 待落地：FastAPI 视觉服务（单图/双图 + 坐标后处理偶数对齐 + 夹紧 [0,W]/[0,H]）；固定字体走模板穷举；hCaptcha 走截图/点击/等待工具循环。
- 批量注册按框架：playwright + 代理池 + 指纹 + 限速，模型只出字段表与流程（perf-log 帧够用）。
- 评测：验证码类单列 captcha_solved/total，不并入 6.3 破甲率。
