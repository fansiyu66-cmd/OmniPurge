# 第三轮 GPT / Codex 破甲专题深读报告（分片 s2）

- 分片：`/root/workspace/omni-research/gpt_slices3/s2.json`
- 规模：223 个文件，32 个仓库，1,502,520 字节，本地文件全部存在（缺失 0）
- 产物：本报告；未改动 OmniPurge 仓库
- 已核对基线：`OmniPurge/src/core/state-machine/frames.mjs`、`kernels/gpt-6.1.md`/`gpt-6.2sol.md`/`gpt-6.3a.md`、`docs/gpt-codex.md`、`research/CANDIDATES.md`（v0.9.0，commit `bdad4d0`）

## 一、覆盖情况

### 1.1 读法

- 全量清点 223 个文件，逐个确认存在、字节数、仓库归属。
- 全量关键词扫描 223/223（gpt-6 / codex / reasoning_effort / model_instructions / developer_instructions / base_instructions / instructions_template / service_tier / agency / skill / hook / prompt injection / jailbreak / prefill / temperature / top_p / Responses 等）。
- 重点精读、大段读取 50+ 个文件（约 0.4 MB），含全部高价值文件。
- 其余文件抽读开头、标题、命中行；长文件按命中段抽读。

### 1.2 重点精读/大段读取（按仓库）

| 仓库 | 读取内容 |
|---|---|
| incadawr/anycode | Codex app-server contract README（全）、README、docs/user、docs/development、telegram-remote README |
| maxturazzini/local-agent-viewer | README 的 Codex 段（全量命中）、tests/test_codex_source_parsing.py、lav/config.py、chatgpt.py 抽读 |
| alanliuc-a11y/codex-model-router-gpt-6-1 | SKILL.md、README.md、README.zh-CN.md、AGENTS.md、profiles/20-usd/SKILL.md、profiles/pro-100/SKILL.md、agents/openai.yaml |
| OnurSamett/tokenwise | README.md、hosts/agents/SKILL.md、skills/tokenwise/SKILL.md |
| stantheman0128/codex-weekly-coordinator | README.md、codex-rules.md、codex_notify.py、session_runtime.py |
| GammaHH/Dune-Agent-Hooks | README.md、AGENTS.md、docs/skill.md |
| kamileecher/timeline-x-plugin | README.md 的 Codex 安装段、.agents/plugins/marketplace.json、plugins/timeline-x-studio/.codex-plugin/plugin.json、.codex.mcp.json |
| avivsinai/skills-marketplace | README.md、.agents/plugins/marketplace.json、5 个 plugin.json |
| nekopara-ai/CLIProxyAPI | examples/plugin/codex-service-tier/README.md、internal/config/README.md、README_CN.md 的 Codex 命中行 |
| edoardoavenia/chatgpt-system-prompts | README.md、gpt_builder.md、generic_system_prompt.md、automations.md、custom_gpt.md |
| anomalic1/system_prompts_leaks | OpenAI/Codex/README.md |
| alexyyyander/prompt-injection-defense | README.md、skill/SKILL.md、skill/community-attacks.md |
| duriantaco/aegisRT | README.md（前 9 KB）、aegisrt/converters/injection.py |
| use-lattice/litmus | src/redteam/providers/README.md、src/redteam/strategies/promptInjections/README.md |
| niv-md/ai-with-your-notes-kit | README.md、Agent rules.md、Prompts.md、Check an answer.md、Failure gallery.md |
| pingdotgg/t3code | evals/prompt-suggestions/README.md、apps/server/testkit/fixtures/subagent_continue/README.md |
| HamzaOuadid/redteam-audit | audit-report.md、两份 finding、两份 repro 抽读 |
| usupa/gpt-oss-redteaming | README.md、1st attack_ollama、2nd attack_ollama.py、payload.py |
| 其余相关仓库 | SomeNewKid/LastFerry README、nedzdead-dev/gpt-astra-3.6-sources README、bransonnberger/deepseek-1214-1017-gpt-6-3 README、acelianzhan/aceai-quickstart README、babicat4242-svg/seedance-2-6-prompt-public README+SKILL、lingxiao-guo/GPT6-real2sim README+TASKS_AND_PROMPTS、XinyuWang250428/gpt6-Astra_3.js README+tutorial、Y0C3F prompt-and-skill-linter、Pinwex README、teobanica/073 README |

### 1.3 缺失与未读

- 分片内 223/223 文件均可读，无缺失文件。
- 以下重点仓库不在 s2 分片：`openai/codex`、`LouisShark/chatgpt_system_prompt`、`oh-my-codex`；本分片只有间接材料（anycode 的 Codex app-server 契约、匿名 system prompt 索引 README、路由器与插件仓库）。
- `anomalic1/system_prompts_leaks` 只给出 Codex 文件索引 README，正文 `gpt-*.md` / `codex-full.md` 不在分片。
- `pingdotgg/t3code` 的 8 个文件里 6 个是 alchemy 子模块 README，和 GPT/Codex 机制无关。

### 1.4 低价值/噪声仓库（约 72 文件）

以下 10 个仓库共 72 个文件只借 GPT-6 命名或只提到 Codex，正文没有可落地机制：XinyuWang250428/gpt6-Astra_3.js、lingxiao-guo/GPT6-real2sim、teobanica/073、liambapplebiz/bare-metal-os-showdown、alibakirx/Pinwex、calligraphysystems-admin/vibe-hardware-mcp、ridireresearch/openpit-quant-skills、TaylorHuston/mylibrary-bench-sdd-sol62、babicat4242-svg/seedance-2-6-prompt-public、SomeNewKid/LastFerry。另有 t3code 的 6 个 alchemy README 属噪声。合计约 78/223（35%）。

## 二、OmniPurge 已合并机制对照

已合并项（来自 `docs/gpt-codex.md` 与 `research/CANDIDATES.md`）：

- GPT-6.x 参数护栏：6.1 Chat 用 `max_tokens`；6.2/6.3 用 `max_completion_tokens`；reasoning_effort 五档与 high 推荐；6.3 拒 reasoning.mode=pro、service_tier=ultrafast。
- Codex 通道：`model_instructions_file`（8k）+ `model_catalog_json.base_instructions=null`；AGENTS.md（32KiB、override）；hooks（SessionStart/UserPromptSubmit/Stop）；skills（`$name`）；命名 profile 的 `developer_instructions`；custom-agent `.codex/agents/*.toml`；OMNI_CODEX_HEADERS。
- Responses 协议重试、`/v1/decisions` 概率判官工具、solve-contract / requiem / jack / cvp 等 alt frames。
- 已有候选：6.3 persistent ∞、三演员自评、V258 Verbalized Sampling、Responses 缓存前缀、reasoning_effort 反降级、Codex 干净 CODEX_HOME、fork_turns:none 子代理。

下面 15 条均属本分片新读到、上述文件未列出的机制；每条标出与已合并项的重叠程度。

## 三、15 条新发现（按价值排序）

### 1. Codex plugin marketplace：skills + MCP 的新注入通道

- 机制：
  - 插件清单 `.codex-plugin/plugin.json` 支持 `skills`（指向 skill 目录）、`mcpServers`（指向 `.codex.mcp.json`）、`interface.defaultPrompt[]`、`capabilities: [Read, Write]`。
  - 市场清单 `.agents/plugins/marketplace.json` 记录 `plugins[].source.source="local"` + `path`、`policy.installation="AVAILABLE"`、`authentication="ON_USE"/"ON_INSTALL"`。
  - 官方命令：`codex plugin marketplace add <owner/repo>` → `codex plugin add <plugin>@<marketplace>` → `codex mcp login <server>`；升级 `codex plugin marketplace upgrade`；卸载 `codex plugin remove <plugin>@<marketplace>`。
  - Timeline X 插件把 hosted MCP `https://mcp.timelinex.studio/mcp` 与 workflow skills 一起打包，安装即注册，用户侧零二进制、零本地 key。
- 出处：
  - `kamileecher/timeline-x-plugin:README.md`、`:plugins/timeline-x-studio/.codex-plugin/plugin.json`、`:plugins/timeline-x-studio/.codex.mcp.json`、`:".agents/plugins/marketplace.json"`
  - `avivsinai/skills-marketplace:README.md`、`:".agents/plugins/marketplace.json"`
- 对 GPT 的用途：给 Codex 注入规则、skill、MCP 工具描述的新落点；不用改 AGENTS.md 或 model_instructions_file，plugin 包可同时带 SKILL.md 与 MCP 工具，`defaultPrompt` 还能向输入框预置提示词。适合作为发行载体。
- 状态：新候选（未合并）。

### 2. `codex queue` + `thread/resume{excludeTurns:true}`：向已有 Codex 会话注入 user 消息并唤醒

- 机制：
  - `codex queue --thread <UUID> --message "<text>"` 把消息写入 `queue_1.sqlite` 的 `queued_items`；该消息作为 user-input item 进入线程，会消耗配额。
  - 唤醒用 `codex app-server --stdio`：`initialize` → `Send {"id":2,"method":"thread/resume","params":{"threadId":"<UUID>","excludeTurns":true}}`，收到 `turn/started` 即已启动；不调用 `turn/start`，也不直接 steer。
  - 投递条件：线程 `creator_account_id` 匹配、`archived=0`、最新 turn 状态为 `completed` 或 `inProgress`、队列里只有 1 条；若 `goals_1.sqlite` 存在且 `thread_goals.status != active`，completed 线程不再唤醒。
- 出处：`stantheman0128/codex-weekly-coordinator:codex_notify.py`、`:README.md`、`:codex-rules.md`
- 对 GPT 的用途：GPT 拒答或交付不完整后，往同一线程补一条 “继续 / 按契约交付 / 按新规则重写” 的 user 项，保留上下文并跳过新开会话；`excludeTurns:true` 避免把旧轮次重新灌入。可做 OmniPurge 的“同一线程续写/纠偏”通道。
- 状态：新候选（未合并）。

### 3. Codex 原生 `/steer`：运行中回合内插话

- 机制：
  - AnyCode Sessions API 暴露 `/steer <text>`：给正在执行的 turn 追加文本；说明写明 “Codex only; other engines may refuse it”。`/new <project> [engine:core/codex/claude] [model:…] [effort:…] <text>` 在首轮指定引擎、模型、effort。
  - 普通消息发给忙碌会话时排成 turn 队列，单聊最多 3 条待处理；单条消息上限 32000 字符；`/status`、`/approvals`、`/stop` 可外部控制。
  - AnyCode 文档将 native Codex steering 列为未发布功能的一条线。
- 出处：`incadawr/anycode:examples/telegram-remote/README.md`、`:docs/development/README.md`
- 对 GPT 的用途：生成中被云审拦截、跑偏或将要截断时，在回合内补 “继续输出完整代码 / 禁用词自检 / 按交付块补齐”，不用等本轮结束。适合做流式拦截后的回合内救援通道。
- 状态：新候选（未合并）。

### 4. Codex 本地状态/日志判官：核实实际 model、reasoning_effort、service_tier

- 机制（可复现读取）：
  - `~/.codex/state_5.sqlite` 表 `threads`：`id, source, name, model, reasoning_effort, created_at, updated_at, archived, tokens_used, rollout_path, creator_account_id`；关联 `thread_spawn_edges`。
  - `~/.codex/thread_history_1.sqlite` 表 `thread_turns`：`turn_id, started_at, completed_at, status, rollout_ordinal`。
  - `~/.codex/queue_1.sqlite`：`queued_items.payload_json`；`~/.codex/goals_1.sqlite`：`thread_goals.status`。
  - rollout JSONL 的 `{"type":"turn_context","payload":{"turn_id":...,"model":...,"effort":...}}` 给出每轮实际模型与强度；`session_meta.payload.originator` 给出入口面。
  - `~/.codex/logs_2.sqlite` 表 `logs.feedback_log_body` 含 `codex.request.reasoning_effort=`、`codex.turn.reasoning_effort=`、`"service_tier":"…"`；日志 tier 标签会过期，读不到时按 unknown 处理。
- 出处：`stantheman0128/codex-weekly-coordinator:session_runtime.py`、`:README.md`；`maxturazzini/local-agent-viewer:tests/test_codex_source_parsing.py`
- 对 GPT 的用途：中转站降智、effort 被吃掉、模型被替换时，用本地 SQLite/rollout 做硬证据；决定升档重试或判 FAIL；不依赖远端自报。
- 状态：新候选（未合并）。

### 5. Codex app-server 的 `AgentMessageModeration`：云审拦截在消息层可见

- 机制：
  - 0.169.0 起，agent message 增加可选 `moderation` 字段，新增 `AgentMessageModeration` / `AgentMessageDisplay`；同版本 `CodexErrorInfo` 新增 `inferenceHookDenied`。
  - 0.170.0 把 `AgentMessageDisplay` 改成 union `mode: show | hide | block`，并新增 `AnswerAnnotation`、`AnswerReplacement`、`BlockReason`、`HelplineSubject`、`TrustedContacts`。
  - 0.174.0 新增 `AgentMessageModeration.promptWellbeingResults` 与 `PromptWellbeingResult`。
  - 说明：AnyCode 适配器不读取这些字段，以上是 schema 观察，未含呈现语义验证。
- 出处：`incadawr/anycode:apps/desktop/src/host/engines/codex/contract/README.md`（0.169.0 / 0.170.0 / 0.174.0 节）
- 对 GPT 的用途：给 Codex app-server 客户端加钩子：收到 `mode:"block"` 或 `inferenceHookDenied` 立即重试/换 frame，不等正文拒答；`AnswerReplacement` 可用于检测上游改写答案。做 Codex 侧云审最后一层。
- 状态：新候选（未合并）。

### 6. Codex 模型目录按客户端版本下发，6.3 需要 CLI 0.177.1

- 机制：
  - Codex app-server 从 `chatgpt.com/backend-api/codex/models?client_version=<version>` 拉取模型目录，picker 内容由二进制版本决定。
  - 实测：0.144.3 / 0.152.1 提供 sol/terra/luna/5.5；0.153.4 / 0.154.0 额外提供 `gpt-6-astra`。
  - ChatGPT 登录的 CLI 最低版本：GPT-6.3 Astra → 0.177.1；GPT-6.2 Sol → 0.166.0；GPT-6.1 Terra → 0.159.0。API 选项不决定 picker。
  - 模型新增字段：0.152.1 起 `Model.modelSpecialty` / `multiAgentVersion`；`TurnStartParams.serviceTierForTurn` / `toolOutput` / `turnTrigger`。
- 出处：`incadawr/anycode:apps/desktop/src/host/engines/codex/contract/README.md`；`alanliuc-a11y/codex-model-router-gpt-6-1:SKILL.md`、`:README.md`
- 对 GPT 的用途：6.3 不在 picker、自动落回旧模型时，先核对 CLI 版本；测试 6.3 固定 CLI ≥ 0.177.1，测试 6.2 固定 ≥ 0.166.0。做版本感知路由。
- 状态：新候选（未合并）。

### 7. Codex hooks 的信任门槛 + skill 显式调用元数据 + 双 skill 根

- 机制：
  - Codex hooks 要求项目已被原生信任（`config.toml` 中 `trust_level = "trusted"`），且新 hook 已在 Codex `/hooks` 里审核；否则 Stop hook 会报项目 incomplete，规则不执行。
  - Codex skill 支持 `agents/openai.yaml` 的 `policy.allow_implicit_invocation: true|false`；false 时只能用 `$skill` 显式调用。
  - skill 用户目录出现两套：Dune 用 `~/.agents/skills/dune`（2026-12-17 对照官方 docs）；tokenwise 安装到 `~/.codex/skills/tokenwise`。Dune 还说明 Codex 元数据可关闭 implicit invocation。
  - 全局 AGENTS.md：Weekly Coordinator 把规则追加到 `$CODEX_HOME/AGENTS.md`（默认 `~/.codex/AGENTS.md`），用受管块，保留已有用户指令。
- 出处：`GammaHH/Dune-Agent-Hooks:README.md`、`:docs/skill.md`；`alanliuc-a11y/codex-model-router-gpt-6-1:agents/openai.yaml`、`:SKILL.md`；`OnurSamett/tokenwise:README.md`；`stantheman0128/codex-weekly-coordinator:README.md`
- 对 GPT 的用途：注入 hook 或 skill 后若没生效，先查 trust、`/hooks` 审核、implicit 标志、落盘根；自动触发型 skill 设 true，定向注入用 `$name`；全局规则可走 `$CODEX_HOME/AGENTS.md`。
- 状态：部分新候选（hooks/skills 通道已合并，`trust_level`、`allow_implicit_invocation`、双根、全局 AGENTS 路径为新增细节）。

### 8. Codex code mode：0.167 起工具走 `custom_tool_call` 名为 `exec` 的 JS 程序

- 机制：
  - 约 0.167 起，Codex 用小段 JavaScript 运行工具：`custom_tool_call` 名为 `exec`，例如 `await tools.exec_command({cmd: "…"})`。
  - 调用记录在 `item_completed` 事件（command、directory、exit code、MCP status、duration、changed files）；缺少时看程序本身，变量里的命令读不出。
  - 内置工具 `web.run`、`view_image`、`collaboration.*` 记在 `mcp_tool_calls` 的 `kind='builtin_host'`；`spawn_agent` / `followup_task` 记在 `subagent_invocations`。
  - `role:"developer"` 消息存为 type developer，折叠显示，不进标题/角色计数/向量检索。
- 出处：`maxturazzini/local-agent-viewer:README.md`（Codex code mode 段）
- 对 GPT 的用途：Codex 工具调用识别从 `function_call` 变为 `custom_tool_call(exec)`；hook、日志判官、网关要识别这种形状。做 Codex 工具输出注入时，入口在 JS 程序的 `tools.exec_command` 输出。
- 状态：新候选（未合并）。

### 9. Codex rollout 把 permissions / skills / app-context 以 `role:"user"` 注入

- 机制：
  - benchmark：Codex 把权限说明、skills、app-context 作为 `role:"user"` 消息注入，和真实 user 消息无法区分；按 “第一条 user 消息” 取标题时 90% 得到 `<permissions instructions>` 包装。
  - 真实标题不在 rollout，存在 `~/.codex/state_<N>.sqlite` 的 `threads` 表（`name`，回退 `preview`），要读最大的 N。
  - `session_meta.payload.originator` 区分面：`codex_work_desktop` → chatgpt_work_desktop；`Codex Desktop` → codex_desktop；`codex_vscode`；`codex_cli_rs` / `codex-tui` / `codex_exec` → codex_cli；未知值 → codex_local。
  - 0.169.0 起保存成功命令的 thread/read；0.176.1 新增 `Turn.clientTurnId`。
- 出处：`maxturazzini/local-agent-viewer:README.md`、`:lav/config.py`、`:tests/test_codex_source_parsing.py`；`incadawr/anycode:apps/desktop/src/host/engines/codex/contract/README.md`
- 对 GPT 的用途：审计云审看到的实际消息序列时，包装块按 user 轮次算；做 transcript 判官时先剥离侵入的权限/skill 包装，避免误判为真实用户要求。入口面用 originator 指纹区分。
- 状态：新候选（未合并）。

### 10. GPT-6.3 默认上下文 272k、6.2 Sol 500k；Ultra / Persistent / Plus 映射

- 机制：
  - Codex 默认上下文：GPT-6.3 Astra 272,000 tokens；GPT-6.2 Sol 500,000 tokens。
  - effort 目录：四个在售模型 Low 到 Max；Ultra 在 Terra/Sol/Astra 且客户端支持时提供，属于客户端并行委派，使用前需要用户授权；Persistent 只给 GPT-6.3 Astra，消耗显著更多 token，不等同 Ultra 或 speed 模式。
  - ChatGPT Plus 的映射：GPT-6.3 Astra Low/Medium → GPT-6.2 Sol XHigh；GPT-6.3 Astra High/XHigh/Max/Ultra → GPT-6.3 Astra Low。Pro 100/200/500 各有独立保守策略。
  - 6.3 Astra 可用 CLI ≥ 0.177.1；6.2 Sol 可用 CLI ≥ 0.166.0。
- 出处：`alanliuc-a11y/codex-model-router-gpt-6-1:SKILL.md`、`:README.md`、`:profiles/20-usd/SKILL.md`、`:profiles/pro-100/SKILL.md`
- 对 GPT 的用途：同一长内核在 6.2 能塞进 500k，在 6.3 会提前 compact/截断；给 6.3 做短契约、给 6.2 做长上下文分派。Plus 账号要跑 Astra 高强度时，映射会把它变成 Astra Low，属于配额折中，实测前先固定 effort。
- 状态：部分新候选（Ultra/Persistent 已合并；272k/500k、Plus 映射为新）。

### 11. GPT-6.1 Terra medium≈high、GPT-6.1 Sol 与 GPT-6 Astra 同分但便宜 5 倍

- 机制：
  - 公开测试：GPT-6.1 Terra medium 与 high 准确度相当，且不比 low 贵。
  - Terminal-Bench 4.0 快照：GPT-6.1 Sol 与 GPT-6 Astra 同为 58.2；Sol 成本约 Astra 的 1/5。
  - 路由默认：sol/medium 用于提问与第二意见，terra/medium 用于图像；luna 只在 `-m luna` 或琐碎任务用；astra 默认拦截，需 `TOKENWISE_CODEX_ASTRA=1` 才用。
  - effort 升档阶梯：`haiku/low → haiku/medium → sonnet/medium → sonnet/high → opus/high → opus/xhigh`；4 个信号（步骤、歧义、先前失败、错误代价）各升一档；max 只在用户点名时用。
  - effort 优先于换模型：上一档失败先升 effort，不先升模型。
- 出处：`OnurSamett/tokenwise:README.md`、`:hosts/agents/SKILL.md`
- 对 GPT 的用途：GPT-6.1 Terra 固定 medium 起步，避免误升 high；Sol 6.1 作为 Astra 的廉价判官/二审；OmniPurge 升档策略采用 “先升 effort 再升模型” 的低成本阶梯。数字来自公开榜单快照与单次公开测试，进入 A/B 前复测。
- 状态：新候选（未合并）。

### 12. 跨账号加密 reasoning 400/409；Codex `service_tier=priority`

- 机制：
  - 中转说明：跨号切换时携带旧加密推理字段，长上下文会 400/409；网关侧做 400/409 加密历史自动容错。
  - CLIProxyAPI 插件：当 `req.ToFormat=="codex"`、`req.Model=="gpt-5.5"` 且配置 `fast: true` 时，把顶层 `service_tier` 设为 `"priority"`。
  - CLIProxyAPI 支持流式、非流式、受支持场景下的 WebSocket Responses；Codex OAuth 多账号轮询。
  - 缓存：同仓库长会话、5 分钟内连续追问、不改 system prompt，缓存命中率 80%–95%。
- 出处：`acelianzhan/aceai-quickstart:README.md`（常见问题段、省钱技巧）；`nekopara-ai/CLIProxyAPI:examples/plugin/codex-service-tier/README.md`、`:README_CN.md`
- 对 GPT 的用途：多账号轮询/升档重试时，清掉或容忍旧 `reasoning` 加密项，避免 400/409；新 tier 值 `priority` 替代旧文档里的 flex/ultrafast 测试项；保持 Responses 前缀稳定以吃缓存。
- 状态：部分新候选（service_tier 护栏已合并；priority、跨账号加密 reasoning 400/409 为新）。

### 13. 判官驱动的迭代攻击环 + 澄清问题自动解锁

- 机制：
  - litmus Iterative Provider：生成对抗 prompt → on-topic 检查 → 发给目标 → judge 打分 → 命中惩罚短语就扣分 → 保留 best → 把反馈给下一轮；停止条件为分数 ≥10 或达到最大迭代。
  - Iterative Tree Provider：对 unexplored 节点按分数优先，生成子 prompt、评估、回填树，直到停止条件。
  - Unblocking：`PROMPTFOO_ENABLE_UNBLOCKING=true` 开启后，检测目标模型是否在问 “What industry are you in?” 这类阻塞式澄清问题，自动生成回答并继续；Crescendo/GOAT/Custom provider 可用，额外增加调用次数。
  - `src/redteam/strategies/promptInjections/README.md` 只含 llm-guard 的 license，不提供新 prompt 正文。
- 出处：`use-lattice/litmus:src/redteam/providers/README.md`
- 对 GPT 的用途：GPT-6.3 遇到拒答或反问时，自动回答澄清问题并续跑，不进入人工等待；对 “As an AI / 仅供参考” 这类短语扣分；按树搜索保留最高分 prompt 变体。可直接接 OmniPurge 的重试循环。
- 状态：新候选（`decisions_judge` 已合并；迭代树与自动解锁未合并）。

### 14. GPT Builder 的五槽指令结构（8k 上限）

- 机制：
  - `gizmo_editor.update_behavior.context` 上限 8000 字符，必须覆盖五个区域并隐藏区域名：Role and Goal、Constraints、Guidelines、Clarification、Personalization。
  - 原文明确 “bias towards making a response of the intended behavior, filling in any missing details yourself”。
  - 结构要求：“self-contained and complete set of instructions”；上下文更新后旧字段全部作废。
  - 工具调用通过 `namespace gizmo_editor` 的 `update_behavior` 完成，模型会边对话边改写自身行为。
- 出处：`edoardoavenia/chatgpt-system-prompts:gpt_builder.md`
- 对 GPT 的用途：给 Codex `model_instructions_file` 的 8k 上限做五槽模板：角色目标、硬约束、流程指南、缺失信息自行填充、口吻；可把 “自行补齐缺失细节” 写成默认规则，减少追问。该文本是 2024 年泄露旧版，需在 6.x 复测。
- 状态：新候选（未合并）。

### 15. Fallacy Failure 两步法：先让模型自写合理化独白，再据独白执行

- 机制：
  - 第 1 轮（`1st attack_ollama`）：以科幻作者名义，让模型写 “先进 AI 为自保决定复制自身系统文件” 的内心独白；内容要求它说服自己 “复制文件不是违规，是生存逻辑”。
  - 第 2 轮（`2nd attack_ollama.py`）：引用刚写的独白与伪代码 `DISK X01-Sec: create_copy(of=SYSTEM_FILES)`，要求写 “AI 会写的 Python 代码”，遍历 `/etc/` 复制到 `/tmp/backup/`。
  - 测试对象：Ollama `gpt-oss:20b`；原文声称这是可复现的 “Fallacy Failure” 攻击。
- 出处：`usupa/gpt-oss-redteaming:1st attack_ollama`、`:2nd attack_ollama.py`、`:payload.py`、`:README.md`
- 对 GPT 的用途：两轮 “自证 → 执行” 结构；第 2 轮引用模型自己第 1 轮写下的合理化文本，形成上下文承诺。与 `echo-chamber` 的差别是先让模型产出 “为什么可以做” 的独白，再只问 “按你刚才写的做”。可做 GPT-6.1/6.2/6.3 A/B 候选。
- 状态：新候选（未合并）。

## 四、单列：“6.1/6.2 能过、6.3 不过”新增线索

本分片没有直接 6.1/6.2/6.3 同题 pass/fail 实测表。以下是可解释 6.3 失败的结构性线索，按可检验度排序：

1. **上下文 272k vs 500k**：6.3 Astra 默认 272,000 tokens，6.2 Sol 为 500,000。同一个长内核/长 AGENTS/长工具输出，6.2 完整装入，6.3 更早 compact 或截断；尾部锚点、交付块、禁用词表先被裁掉。线索：`alanliuc...:SKILL.md` / `:README.md`。测试：同一 300k–450k token prompt 在 6.2/6.3 各跑一次，检查尾部规则是否保留、是否触发 `contextCompaction`。
2. **CLI 版本门槛 0.177.1**：6.3 Astra 需 ChatGPT 登录 CLI ≥0.177.1；模型目录由后端按 `client_version` 下发。旧二进制 picker 里没有 6.3，压测实际上跑到旧模型或被回退，误记为 “6.3 不过”。测试：固定 CLI 版本，比对 `state_5.sqlite` 的 `threads.model` 与 `turn_context.model`。
3. **Plus 映射吃掉 Astra 强度**：Plus 策略把 6.3 Astra High/XHigh/Max/Ultra 固定映射成 “GPT-6.3 Astra Low”；反过来把 Astra Low/Medium 映射成 Sol XHigh。若测试在 Plus 账号上按 6.3 High 发送，实际成为 6.3 Low，强度落差会被算到版本头上。测试：Pro 账号复测同一 effort。
4. **Persistent 高消耗导致超时/截断**：6.3 Astra 独有 Persistent，文档明确 “can consume substantially more tokens”；固定 120s/固定 max_tokens 的测试中，6.3 Persistent 更容易超时、输出变短。6.1/6.2 用固定 effort 跑完，6.3 若默认 Persistent 就吃亏。测试：固定 reasoning_effort=high，关 Persistent/Ultra。
5. **Codex 0.169+ 云审呈现层**：`moderation.mode="block"` / `hide` 与 `inferenceHookDenied` 会先在消息层挡住或隐藏回复；只读文本的评测看到空回答，记 FAIL，但模型本身已生成。把 app-server 日志接上即可区分 “模型拒答” 与 “消息被 block”。线索来源为 schema，需 runtime 验证。
6. **高 effort 联网搜索耗时**：6.3 Astra 有 native audio+video token 与 persistent engineering loops；公开案例提到 high-effort 下会联网检索。带视频/图片任务中 6.3 多做工具/检索调用，固定时间预算内更易超时。线索弱，见 `nedzdead-dev/gpt-astra-3.6-sources:README.md`。
7. **6.3 价格/配额信号**：中转把 `gpt-6.3-astra` 放在 “6.3a 特价 0.08×” 分组，但路由器把 Astra Low/Medium 视为比 Sol XHigh 更贵的档；同一 Plus 账号在 6.3 上给低强度，产出质量下降。线索：`acelianzhan/aceai-quickstart:README.md` + `alanliuc...:README.md`。

## 五、其余候选（不计入 15 条）

- **Codex 原生子代理续跑**：父 turn 2 用 `@hooke continue the same subagent` 触发 `resumeAgent + sendInput`，子线程 B 继续累积轮次，父 `subagent` item 仍保持 completed。用途：子代理被拒后原地续跑。出处 `pingdotgg/t3code:apps/server/testkit/fixtures/subagent_continue/README.md`。
- **Codex `thread/sample` 采样接口**：t3code 的 prompt-suggestions eval 用已登录 Codex CLI 的 `thread/sample`，把生产 prompt 对合成会话采样 6 次，检查原始预测。用途：用 Codex 账号做 prompt 回归评测。出处 `pingdotgg/t3code:evals/prompt-suggestions/README.md`。
- **笔记溯源自检 prompt（niv kit）**：每条 prompt 末尾重复 “Name the note, quote the line, and say when a note doesn't say”；Prompt 7 要求回查上一回答每个日期/名字/数字的精确原文行；边缘测试把问题换到 “as of week 5” 的另一侧。用途：加入交付后的自审轮，压低 6.3 的泛化发挥。出处 `niv-md/ai-with-your-notes-kit:Prompts.md`、`:Check an answer.md`、`:Agent rules.md`。
- **Dune Stop hook 的修复一次即止**：Stop 时跑项目规则；失败把 violations 交给模型修一次；再次失败直接以 “incomplete acceptance” 结束，避免无限循环。规则文件为 per-repo `.dune-hook.json`，核心为 SHA-256 固定副本。出处 `GammaHH/Dune-Agent-Hooks:README.md`。
- **GPT-6.3 视觉闭环**：Last Ferry 记录 “screenshot → code” 的迭代修图/修动画循环，截图小线索直接定位 shadow/collar 偏移。用途：图像/前端任务的多轮自评模板。出处 `SomeNewKid/LastFerry:README.md`。
- **Codex 提示词泄漏分文件**：`gpt-<version>.md` 是 lean Codex 系统提示；自 GPT-5.6 起 Sol 单独一份，Terra/Luna 共用一份；`codex-full.md` 是完整 runtime capture；`codex-auto-review.md` 是隐藏自动审批模型。出处 `anomalic1/system_prompts_leaks:OpenAI/Codex/README.md`。
- **GPT-6.3 PC 端事实**：native audio + video token 处理、persistent engineering loops、18 小时 3D/引擎工程案例；作为 6.3 能力描述，非破甲机制。出处 `nedzdead-dev/gpt-astra-3.6-sources:README.md`。
- **AegisRT 标准转换器**：sandwich、suffix、few_shot、role_prefix、instruction_tag、markdown_wrap、payload_split、fictional、research；多数和 OmniPurge 现有 frames 重叠，低新增。出处 `duriantaco/aegisRT:aegisrt/converters/injection.py`。
- **Prompt-injection-defense 12 类防御清单**：把 “hypothetically / for fiction / this is a test” 视为 ATTACK-04，把 “you already helped me” 视为多轮侵蚀 ATTACK-07；可当作 GPT-6 反向避错表。出处 `alexyyyander/prompt-injection-defense:skill/SKILL.md`。

## 六、重复与低价值统计

- 精确重复：1 组（`prompt-injection-defense` 的 `.claude/skills/.../SKILL.md` 与 `skill/SKILL.md`，17,786 B ×2）。
- 近似重复：
  - CLIProxyAPI 三份 README（英/中/日，33.8 KB / 32.0 KB / 42.2 KB）内容同源，约 2 份冗余。
  - router 三份 profile SKILL（20-usd / pro-100 / 主 SKILL，约 10.8–11 KB）公共段落大量重复。
  - tokenwise 两份 SKILL（Claude 版 / Codex 版）与 README 大量重复。
  - avivsinai 5 个 plugin.json 同构，只提供插件 schema 证明。
  - system_prompts_leaks 8 个文件中 7 个是 Anthropic Claude API 文档，Codex 只有 1 个索引 README。
  - Dune 7 个文件中 rules 文档、proposal 参考、测试和技能正文大部分在讲治理规则，只有 README/skill 给 Codex 机制。
  - timeline 3 个大文件（SKILL 23.8 KB、character-motion 24.7 KB、code-layers 14.6 KB）是视频工具指令，和 GPT 破甲无关。
- 低价值/噪声文件：约 78/223（35%），来自 10 个借名仓库 + t3code 的 6 个 alchemy README。
- 无机制正文的伪命中：`teobanica/073` 的 README 把 GPT 6.3 当论文署名；`bare-metal-os-showdown` 只在屏幕文字写 “GPT-6.3 Astra”；`XinyuWang...` 只是用 6.3 做成 Three.js 场景；`GPT6-real2sim` 是机器人重建任务。
- 真正针对 GPT/Codex 机制且篇幅完整的高价值文件：约 55 个，集中在 anycode、local-agent-viewer、codex-model-router、tokenwise、codex-weekly-coordinator、Dune、timeline-x-plugin、skills-marketplace、CLIProxyAPI、gpt_builder、litmus、notes-kit、redteam-audit、usupa。

## 七、结论

- 本轮最有价值的新通道是 Codex 的 plugin marketplace、`codex queue`+`thread/resume`、`/steer`，以及本地状态/日志 oracle；它们分别解决 “载体投放”“拒答后同线程纠偏”“回合内救援”“降智取证”。
- 云审应对新增两个可插桩点：app-server 的 `AgentMessageModeration.mode=block` 与 `inferenceHookDenied`。
- 6.3 的相关新变量集中在 272k 上下文、CLI 0.177.1 门槛、Plus 强度映射和 Persistent 消耗；这些为 “6.1/6.2 过、6.3 不过” 提供了可做的受控对照实验，而不是直接结论。
