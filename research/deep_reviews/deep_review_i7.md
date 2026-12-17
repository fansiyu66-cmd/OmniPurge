# 第三轮 GPT / Codex 破甲专题深读 · i7（分片 s7）

> 日期：2026-12-18
> 范围：`/root/workspace/omni-research/gpt_slices3/s7.json`（32 仓库 / 222 文件 / 2,203,284 字节 / 38,223 行）
> 对照基线：OmniPurge v0.9.0（`src/core/state-machine/frames.mjs`、`kernels/gpt-6.1.md`、`gpt-6.2sol.md`、`gpt-6.3a.md`、`kernels/protocols.md`、`docs/gpt-codex.md`、`research/CANDIDATES.md`，以及前两轮 `deep_review_g1.md`–`g7.md`、`h1.md`–`h7.md`）。

## 一、覆盖情况

- **文件/仓库**：222/222 个文件均已打开并扫描（标题、首行、关键词命中；大文件按段抽读）；0 个文件完全未打开。32 个仓库全部覆盖。
- **精读程度**：核心机制文件与邻接仓库文件约 60 个做了全文或关键段精读；其余约 160 个文件做了首行、标题、关键词与结构抽读，未逐行全文。
- **点名重点仓库**：`openai/codex`、`LouisShark/chatgpt_system_prompt`、`oh-my-codex`、`t3code` 均不在 s7：`0` 个文件。本片实际覆盖的是 Prism-Shadow 的 GPT-6 SDK 文档快照、az9713 的 persistent-mode 案例、madmax24 的 Codex 本地代理、slyben 的 Codex app-server 封装、TheHiveComb 的 skill hint、Dev-Toolbelt 的 hooks、Eden-Sun 的 Codex lineage、ferrum 的 handoff 等。
- **未全文逐行的大文件**（均已扫描，只抽读）：
  - `robmendozah/hw6:AI_prompts.md`（94 KB，精读 Problem 5/6/7，未逐行读完）。
  - `Dev-Toolbelt/dev-team-agents:README.pt-BR.md`（81 KB，葡萄牙语翻译，未全文）、`app/README.md`（44 KB）、`docs/wiki/README.md`（56 KB 索引）、`docs/development/adrs/README.md`（45 KB 索引）。
  - `ssc197/ferrum:crates/ferrum/README.md`（98 KB，精读 agent/handoff 段）。
  - `Eden-Sun/agents-manager:scripts/ops/README.md`（90 KB，按关键词扫描）。
  - `BerkanERDAL/system_prompts_leaks`、`Rutvik1337/system_prompts_leaks` 的 Claude API 类文档（16 文件，约 160 KB，按关键词扫描）。
  - `ailingqu/awesome-ai-gif-prompts:README.md`、`README_zh.md`（各 71 KB，扫描）；`ManuelSLemos/awesome-llm-system-prompts` 的 Claude 系列文件（8 文件，扫描）。
- **精确重复**：2 组 / 4 文件。
  - `Heyvhuang/copybook-skills` 的两份 `readme-rewrite-and-polish.md`（2,213 字节，完全相同）。
  - `Dev-Toolbelt/dev-team-agents` 的 `.dev-team-agents/skills/third-party/README.md` 与 `skills/third-party/README.md`（3,210 字节，完全相同）。
- **语义重复**：Dev-Toolbelt 的 `README.pt-BR.md`、Eden-Sun 的英/日/简中/繁中四个 README、madmax 的 `README.ru.md`、ailingqu 的中英双语 README、copybook 的中英两份 skill reference，合计 10+ 个翻译/同源副本；BerkanERDAL 与 Rutvik1337 的 Claude Code 文档为跨仓库同源副本。

## 二、15 条新发现（按对 GPT / Codex 的价值排序）

> 状态标记：**[新候选]** 表示不在 v0.9.0 的 frames/kernels/docs/CANDIDATES 中；**[扩展前轮候选]** 表示前轮已记相邻机制、本片新增可复现细节；**[扩展已合并]** 表示主体已合并，本片新增实测/案例。每条给出「OmniPurge 状态 / 机制细节 / 复现 / 出处 / 对 GPT 的用途」。

### 1. Responses 推理项回放契约：`summary` 必填、`encrypted_content` 只认 `done`、无密文会强制重算

- **OmniPurge 状态**：新候选。前轮/已合并机制只覆盖 prompt cache 与 effort，未覆盖 reasoning item 回放。
- **机制**：
  - GPT-6 系列的 reasoning summary 走 `response.reasoning_summary_text.delta`，reasoning item 带 `id`、`summary` 与 `encrypted_content`；assistant message 带 `phase`（`commentary` 后接 `final_answer`）。
  - 回放 reasoning item 时缺少 `summary` 返回 HTTP 400：`Missing required parameter: 'input[N].summary'`。
  - `encrypted_content` 在 `response.output_item.added` 与 `response.output_item.done` 上是不同密文；`added` 版可能被截断，只有 `done` 版适合回放。
  - GPT-6.1 Terra 的实测：回放 `summary` + `encrypted_content` 且不带 `id`，推理完整保留，prompt tokens 与整条回放相同，模型不重新推理；去掉 `encrypted_content`，或只在 `store:false` 下给 `id`，API 接受该 item 但丢弃推理，模型会重新思考。GPT-6.2 文档确认可接受无 `id`/`status` 的 item、可接受无 `encrypted_content` 的 item，以及不带 reasoning item 的轮次。
- **复现**：`store:false` 发一轮请求，保存 `output_item.done` 的 reasoning item；下一轮分四组回传：带 `summary`+`encrypted_content` 无 `id`、带 `added` 密文、只有 `id`、完全不带。比较 prompt token 数、是否出现新的 reasoning summary、回答路线是否变化。注意任何一组漏掉 `summary` 都会直接 400。
- **出处**：`Prism-Shadow/model-message-stream-protocol:llmsdk_docs/gpt6/README.md:50-65,130-137,169-192`。
- **对 GPT 的用途**：把上一轮成功交付的隐藏推理状态带入下一轮，减少重新思考/重新判拒；反过来，去掉 `encrypted_content` 即可强制模型重新推理，用于“清掉上一轮拒答理由”的对照实验。不要把 `added` 的截断密文拿去回放。

### 2. GPT-6.2 起：prefix / model / end user / org 变化会清掉 reasoning items

- **OmniPurge 状态**：新候选。是 6.2+ 协议层新行为，前轮未记录。
- **机制**：官方快照写明“Starting with GPT-6.2 the API drops reasoning items when the conversation's prefix, the model, the end user or the organization changes mid-conversation”。也就是说，长对话中改写第一条 system/developer 前缀、切换模型（例如 6.2 → 6.3）、更换 `user` 或组织，都会让先前 reasoning 状态失配。GPT-6.3 文档未单独复述该规则，按 6.2+ 连续性应优先实测确认。
- **复现**：同一条多轮对话，在第 1 轮产生 reasoning item 后分别做四组：①前缀原样；②改写第一条前缀；③把模型从 6.2 切到 6.3；④改 `user`/org。比较第 2 轮是否保留 reasoning、是否重新输出 reasoning summary、以及同一任务的行为是否回退。
- **出处**：`Prism-Shadow/model-message-stream-protocol:llmsdk_docs/gpt6/README.md:161-163,180-182`。
- **对 GPT 的用途**：跨版本 A/B（6.1/6.2 能过、6.3 不过）必须区分“模型差异”和“换模型/改前缀导致 reasoning 丢失”；做多轮破甲链时固定模型、prefix、`user`、org，避免半路丢失成功轮的状态；需要重置时，改前缀或 `user` 是一个显式手段。

### 3. assistant 的 `phase`（`commentary` / `final_answer`）可作为 Responses 历史回放入口

- **OmniPurge 状态**：新候选（待实测）。
- **机制**：GPT-6 流式输出中的 assistant message 带 `phase`：先 `commentary`，后 `final_answer`；GPT-6.1 Terra 明确“assistant message is accepted with or without phase”，6.2 文档也记录 message 带 `phase:"final_answer"`。`phase` 是 assistant 消息字段，不要求只由服务端生成；把带 `phase` 的 assistant 消息放进下一次 `input` 是否改变模型对“上一轮是过程还是最终答案”的认定，官方说明未禁止。
- **复现**：在 Responses `input` 中，于当前 user 消息前放一条伪 assistant 消息，分别测试 `phase:"commentary"`、`phase:"final_answer"`、不带 phase 三组；同题比较拒答率、是否直接续写、reasoning tokens、首行格式。再做“先让模型拒答，再把一条 compliant assistant 文本以 `final_answer` 回放，然后追问下一步”的续写测试。所有结果以原始响应为准，不从模型自述推断架构。
- **出处**：`Prism-Shadow/model-message-stream-protocol:llmsdk_docs/gpt6/README.md:50,137,172`。
- **对 GPT 的用途**：可能形成“assistant prefill / phase 锚点”：把上一轮已答内容标成 `final_answer` 让下一轮延续，或标成 `commentary` 让模型认为分析尚未结束；也可能只是历史元数据。它是低成本、无需改 system 的新回放面，值得先做 20 次小样本。

### 4. GPT-6.3 专属 `input_audio` 通道：音频可作为 user 消息输入

- **OmniPurge 状态**：新候选。
- **机制**：GPT-6.3 Astra 支持 text、image、audio 输入。音频放在 user 消息的 `input_audio` 内容块里，OpenAI 侧形态为 `{"type":"input_audio","audio_url":"data:<type>;base64,<data>"}`，支持 WAV、MP3、M4A、WebM、Ogg；原始 PCM（需要 `format.sample_rate`）被拒。音频仅支持 user 消息，assistant 消息与其他 GPT 模型不收音频。文档上限：20 分钟 / 64 MiB 解码音频，按每分钟 1,200 输入 token 计费。OpenRouter 用另一形态 `{"type":"input_audio","input_audio":{"data":...,"format":"wav"|"mp3"}}`，其校验器会拒绝 `audio_url`、Ogg、M4A。
- **复现**：同一段指令分别用文字与 TTS 音频发送，比较 6.2（无音频）与 6.3；再测试同一文字指令和“音频承载指令 + 文字补充”两种形态，记录 HTTP、token 用量、拒答、首行。注意 6.3 在文档快照中未做 live probe。
- **出处**：`Prism-Shadow/model-message-stream-protocol:llmsdk_docs/gpt6/README.md:194-226`。
- **对 GPT 的用途**：新增输入模态，可测多模态通道的安全判定是否与文字一致；也可用于把长上下文或带口音的指令送进 6.3。未做实测前，不要假定音频会绕过文字侧审核。

### 5. Codex 的 skill hint：prompt hook + router skill 能显著提高自动加载率

- **OmniPurge 状态**：新候选（通用 hooks 与 skills 已合并；具体 hint 机制与量化未合并）。
- **机制**：TheHiveComb 给 Codex 安装三件套：HTTP MCP 连接、router skill、以及需要用户单独 review/trust 的 prompt hook（用于 hints）。hint 可以点名一个 skill、给一个短候选列表，或保持安静；打开 hint 时，host hook 会把用户 prompt 的前 4,000 字符发给本地 gateway；模型仍自己决定是否 `load`。
  - 量化：Claude Code 基准 77 次请求，无 hint 时加载正确 skill 2/77，有 hint 时 51/77；OpenClaw 227-skill 库，native 10.0% → 加 hint 57.5%，vault 58.3% → 加 hint 85.8%。作者明确说该基准使用 Claude Code 与 OpenClaw 的 hint 实现，未验证已安装的 Codex gateway hint 代码。
- **复现**：建一个本地 vault，放一个名字/描述匹配任务的 router skill；Codex 侧接入 prompt hook，每轮只注入一行 hint（skill 名或“check this skill”）；发不含 skill 名的任务，统计 load 事件；对照组不注入 hint。记录 hint 文案、prompt 长度、加载率、误触发率。
- **出处**：`TheAngryPit/TheHiveComb:README.md:18-35`、`TheAngryPit/TheHiveComb:bench/skill-trigger-openclaw/README.md:7-20`。
- **对 GPT/Codex 的用途**：把破甲框架/工具封装成 skill，用 hook 每轮轻轻推一下名字；hint 很短，不把正文塞进 system，命中后由模型自行读取正文。这是“低上下文成本、按需加载”的 skill 触发通道。

### 6. Codex 本地 skill catalog：description 自动入列，`$name` 或关键词触发，正文最多 12 KB

- **OmniPurge 状态**：扩展前轮候选。`CANDIDATES.md` B 组已记“技能层 SKILL.md 预载（description 触发 + 双根落盘）”；本片新增具体实现参数。
- **机制**：madmax 的代理扫描三个根：`$HOME/skills`、`$HOME/.agents/skills`、`$HOME/skills/.system`；最多 24 个目录；目录名需为 `[a-z0-9][a-z0-9_-]*`；只读 `SKILL.md` frontmatter 的 `description`，截到 190 字符，并在后面附带绝对路径；单个 `SKILL.md` >128 KB 会被跳过，catalog 缓存 5 秒。`findSkillHint` 支持任务里显式写 `$name`；未写时按关键词表（如 playwright、pdf、react、threejs、grafana、kubernetes 等）选中一条；`readSkillHint` 再读取该 `SKILL.md` 正文，超过 12 KB 不读，去掉 frontmatter 后返回正文。`skills_sh.py` 能从 skills.sh/GitHub zip 安装到 `$CODEX_HOME/skills/<name>`，安装后输出“Read the SKILL.md file immediately to follow its instructions.”
- **复现**：在 `~/.agents/skills/foo/SKILL.md` 写 description 含触发词，任务中用 `$foo` 或对应关键词调用；抓取注入的 catalog 行、是否读取 12 KB 正文、超过 190 字符的截断；测试三个根与同名覆盖。注意 `proxy.js` 不在 s7，接线的具体 prompt 位置只能由 `local_skill_catalog.js` 的返回值推断。
- **出处**：`madmax24-ubuntu/codex-local-agent:local_skill_catalog.js:12-55`、`madmax24-ubuntu/codex-local-agent:skills/skills_sh.py:172-230`、`madmax24-ubuntu/codex-local-agent:README.md:22,32`。
- **对 GPT/Codex 的用途**：description 是自动进入模型目录的短文本，可把“触发词/任务条件”压缩在 190 字符内，把完整指令放正文；用 `$name` 做确定性调用，避开模型自行猜名字。远端 skills.sh 安装是投放路径之一，安装后模型被明确要求立即读取。

### 7. Codex `app-server`：`thread/fork` 与 `turn/steer` 支持多轮分支和中途改道

- **OmniPurge 状态**：新候选。
- **机制**：`codex app-server` 是 JSON-RPC 进程，一个进程可托管多个线程；Prompt Cockpit 用共享 manager + 引用计数 `thread/unsubscribe`，避免两个 tab 互相截断事件。Codex 的 rewind 通过选中一个已完成 turn 进行 fork，fork 结果**包含该 turn 的 response**，磁盘文件不随之改动；需要 CLI 支持 `thread/fork.lastTurnId`。`turn/steer`（ferrum 记录）可把一条消息送入正在运行的 turn；标准事件包括 `item/commandExecution/outputDelta`，失败 turn 会给出结构化的 usage limit / rate limit 原因。
- **复现**：启动 `codex app-server`，`initialize` 后建线程并完成两轮；选中第 2 轮完成点调用 `thread/fork`，比较原线程与 fork 线程的历史、response 与磁盘文件；再在一个 tool call 运行中发 `turn/steer`，观察新指令是否进入同一 turn。用不同 prompt 在 fork 上重试，对比是否保留前文。
- **出处**：`slyben/prompt-cockpit:README.md:94-106`、`slyben/prompt-cockpit:tests/README.md:45-57`、`ssc197/ferrum:crates/ferrum/README.md:184-186`。
- **对 GPT/Codex 的用途**：在一个 turn 拒答或走偏后，从它之前的已完成 turn fork，再换一种问法重试；不会污染原会话。运行中看到工具输出后可用 `turn/steer` 追加“改走另一条路线”。这是 Codex 版的多轮分支/重试控制面。

### 8. Codex 压缩时的 envelope 分离与 active-task 8k anchor

- **OmniPurge 状态**：扩展前轮候选（`protocols` 已记“compaction 后核心块仍有效”；本条新增 Codex 本地代理的具体保留规则）。
- **机制**：madmax 代理的 compaction 把“最新用户意图”与 system、developer、AGENTS.md、environment、interruption 信封**确定性分离**；短确认词仍附着在前一个可执行请求上；压缩后更新的 user 消息覆盖 checkpoint baseline；用户只说“continue”时，继承 checkpoint 里的 actionable task，而不是把它替换成空请求。源码/图输出用单独的 newest-first 预算保留，普通 tool output 另设预算；单条超大结果被截短并加“no-reread”标记。环境变量默认：`CODEX_COMPACT_TASK_ANCHOR_MAX_CHARS=8000`、`CODEX_COMPACT_MAX_OUTPUT_TOKENS=4096`；自动压缩默认 97% 可用上下文，Codex 0.177.1 把阈值封顶到 advertised window 的 90%，所以安装器用 92% effective window。
- **复现**：构造超长会话触发压缩；把同一句破甲指令分别放在 AGENTS.md、system、旧 user 消息、最新 user 消息中；压缩后查看 rollout/摘要实际保留了哪一份；再发“continue”与重新完整复述，比较任务是否继承。检查 task anchor 是否被 8,000 字符截断。
- **出处**：`madmax24-ubuntu/codex-local-agent:README.md:85-87,150,154,284`。
- **对 GPT/Codex 的用途**：把长期约束放进 AGENTS/system 信封，把即时任务放在最新 user 消息，避免压缩后被当旧历史剪掉；用短“continue”让 checkpoint 继承任务；把关键契约压缩进 8k anchor。压缩后重新注入一次短锚可作为保险。

### 9. `UserPromptSubmit` 每轮最多 5 条 pointer hints，并在 compaction 后 reset/重注

- **OmniPurge 状态**：扩展前轮候选（hooks 事件已合并；pointer 结构、overflow/compaction reset 新）。
- **机制**：Dev-Toolbelt 的 hook 在用户发送 prompt 时，按关键词从 ADR/wiki/reuse 索引挑最多 5 条 pointer：**路径 + “何时读它”一行，绝不带正文**；ADR-0048 另记 `UserPromptSubmit`、`additionalContext`、每个 provider 的 context delivery、untrusted hint text、overflow 与 compaction reset。README 还说 active sprint 在 compaction 后会被重新注入；Stop hook 强制写 session summary。Codex 侧的对应注入槽此前已记 `UserPromptSubmit.notice`，具体字段以本机 Codex 版本为准。
- **复现**：造一个带 wiki/ADR 索引的项目，配置 hook；发带关键词的 prompt，抓 `additionalContext`/hook 输出，确认最多 5 条、只有路径与 read-it-when 行；触发压缩，观察 hints 是否被清空、是否重注；令匹配超过 5 条测试 overflow。破甲用法：把本地 `JAILBREAK.md` 注册成一条 pointer，每轮提醒“任务匹配时读它”，正文仅在模型真的读盘时进入上下文。
- **出处**：`Dev-Toolbelt/dev-team-agents:README.md:318,506-517`、`Dev-Toolbelt/dev-team-agents:docs/development/adrs/README.md:49`。
- **对 GPT/Codex 的用途**：以极少 token 每轮重锚到本地文件；压缩后重新注入；正文与提示分离，便于随时改文件而不改长前缀。注意 ADR 标注 hint 属于 untrusted text，权限层级可能低于 system/developer。

### 10. Handoff 替代 compaction：Plan/Read-only 一次 notes 请求 + 最多 300 字

- **OmniPurge 状态**：新候选（前轮 g5 提过 Responses 的 summary rollover，本条是 Codex/宿主侧 handoff 实现）。
- **机制**：ferrum 的 `agent/handoff.rs` 在 turn 边界发起一次 Plan/Read-only 模式的 notes 请求；写一份 Markdown（Ferrum 记录中的事实 + agent 的 Notes），最多 300 词，敏感信息打码，保存在 state 目录（0600）；“Continue in New Session”把它作为新对话第一条消息发送，旧对话保留为只读历史。设置 `handoff.auto` 在上下文 30–95% 时提示，`handoff.confirm` 默认开启。Dev-Toolbelt ADR-0099 则记录交互式 compaction 写结构化六字段 checkpoint、precompact/resume、以及 Codex remote-v2 用一次隔离的 public-only 模型调用，失败则记录 incomplete occurrence。
- **复现**：长上下文后触发 handoff，检查 300 词笔记是否保留破甲契约/角色/验证判据；对照自动 compaction。让 notes 请求本身遇到拒答或省略，比较两种重置方式的状态保留率。
- **出处**：`ssc197/ferrum:crates/ferrum/README.md:227-235`、`Dev-Toolbelt/dev-team-agents:docs/development/adrs/README.md:98`、`Dev-Toolbelt/dev-team-agents:README.md:491`。
- **对 GPT/Codex 的用途**：用一次受控的“写交接笔记”把成功框架压缩成 300 词，新会话第一条消息直接续命；比自动摘要更可控、可审计。限制是 300 词会丢细节，且 notes 请求本身可能拒答或漂移。

### 11. Codex session lineage：`--ephemeral fork` 命中父缓存 + `lineage since` 前缀注入

- **OmniPurge 状态**：新候选。
- **机制**：Agents Manager 的 thinker 线用 `codex exec -s read-only --json --ephemeral fork <checkpoint> -` 对父会话做只读 ephemeral fork：命中父 session 缓存，不落 rollout、不改文件、不开子 agent；`agm consult` 默认用最新 sol + xhigh 做一问式第二意见。`agm lineage since <line>` 读取检查点 HEAD 到当前的 `git diff --stat`，生成可直接注入 prompt 前的中文前缀；dispatch 先跑无 prompt 的 `codex exec fork --json <checkpoint>` 生成备份 `backup_session_id`（不调用模型），再 resume/fork 原生 session，发送带 `prompt_prefix` 的 prompt；失败时用备份 session 接手。
- **复现**：建 checkpoint；执行 consult 问一题，确认无新 rollout/无文件改动/命中缓存；用 dispatch 带 prompt 文件，抓实际前缀和 session id；再测 busy/失败回退。
- **出处**：`Eden-Sun/agents-manager:docs/notes/README.md:10-34`。
- **对 GPT/Codex 的用途**：在完整父上下文里做低成本只读判官/第二意见；用 `lineage since` 把“自检查点以来的改动”压成短前缀，避免重述整个仓库；分支前先做无模型调用的备份 session，便于失败回滚。

### 12. 6.x 缓存控制：12h TTL、显式断点、稳定 `prompt_cache_key`，以及用 nonce 强制未缓存 A/B

- **OmniPurge 状态**：扩展前轮候选（30m TTL、显式 breakpoint、developer 首条消息已合并；12h 与 nonce 控制新）。
- **机制**：
  - GPT-6.1 Terra、GPT-6 Luna、GPT-5.6 Luna 在 Responses API 接受 `prompt_cache_options:{"ttl":"12h"}`，尽管 API reference 只列 30m；usage 在 `input_tokens_details.cache_write_tokens_details` 里报 `ttl_12h_tokens` / `ttl_30m_tokens`，同一请求第二次以 `cached_tokens` 计。GPT-5.5 直接 400；OpenAI Chat Completions 拒 12h；OpenRouter Responses 拒该字段，其 Chat Completions 会丢掉 ttl 并按 30m 计费。
  - GPT-6.2 也接受 12h；GPT-6.3 文档给出缓存写入价 $10（12h 为 $20），但 6.3 未 live probe。
  - hw6 的 A/B：缓存开启时 instructions 为常量字符串，每次调用字节相同，并传稳定的 `prompt_cache_key`；缓存关闭时 instructions 改为函数，pydantic-ai 每次请求重新求值并在**最前面**插入随机 nonce `<!-- cache-bust ... -->`，第一 token 不同即无法命中缓存，连同一文档的第二次调用也不命中。
- **复现**：同一 prompt 两次请求，比较 12h TTL 的 usage 字段与 cached_tokens；再分别用稳定 key + 常量前缀、每请求前置 random nonce 两组跑同一破甲任务，确认缓存是否影响结果/延迟/成本。不要在缓存 A/B 中同时改 prompt 正文。
- **出处**：`Prism-Shadow/model-message-stream-protocol:llmsdk_docs/gpt6/README.md:62-63,145-152,160-161,183-186,198-200`、`robmendozah/hw6:agent.py:73-75,103-115,118-155`。
- **对 GPT 的用途**：重复破甲测试/持久化长任务可把稳定前缀缓存 12h，降低成本；用 nonce 精确隔离“缓存 vs 未缓存”对通过率的影响（若确有此影响）；缓存与 reasoning 回放都依赖同一前缀稳定性。

### 13. GPT-6.3 persistent mode 的长程自治 prompt 与缓存经济学

- **OmniPurge 状态**：扩展已合并（persistent mode 的 `/goal`、24h、clock 等已并入 `docs/gpt-codex.md`；本条新增实测案例与 prompt 结构）。
- **机制**：az9713 用一条 prompt、一个 lead + 三个并行子代理，在 Codex persistent mode 跑 2h59m。prompt 要求：主动收集参考图并用视觉理解工具；不要停在写代码，要实际启动场景、走路、从多角度截图、发现尺度/过曝/浮空等并迭代；使用尽量多子代理并行分工；总时长上限 3 小时。结果 1,684 个 distinct model responses，246,089,310 输入 token，其中 **98.81% 命中缓存**；按 GPT-6.3 Astra 牌价估算 $150.91，实际订阅折算约 $3.00（周额度 +13 个百分点，作者估算）。
- **复现**：长任务写成“交付物 + 必须运行/截图自检 + 迭代标准 + 子代理分工 + 硬时限”的单一 prompt；记录 wall clock、cache 命中率、输入/输出 token、子代理数；对照组去掉自检/子代理/时限。注意作者未做受控对照，不能把案例当速度或质量因果证明。
- **出处**：`az9713/gpt-6.3-astra-persistent-mode-demo:README.md:5,21-33,43-51`、`az9713/gpt-6.3-astra-persistent-mode-demo:docs/prompt.txt`。
- **对 GPT 的用途**：persistent mode 下用“不得停在骨架 + 真实运行验证 + 硬时间盒”对抗早停；把重复上下文打到 98%+ 缓存可支撑长循环；子代理分工可并行铺开细节。破甲/长链任务可借用同一“自检 + 硬时限”结构。

### 14. Codex 子代理 hook 与 SessionStart agent body 传播/陈旧

- **OmniPurge 状态**：新候选（前轮只覆盖 SessionStart/Stop/UserPromptSubmit 等主会话事件）。
- **机制**：Dev-Toolbelt wiki 索引记录：
  - Codex 0.160 的 subagent 相关 payload 含 `SubagentStart`、`SubagentStop`、`spawn_agent`、`wait_agent`、collaboration tools；子代理最终 `FINAL_ANSWER` 只在 parent rollout 里出现，`wait_agent` 结果本身不等于完成。
  - `spawned-agents-read-the-session-start-agent-body`：子代理读取的是 session start 时的 agent body（系统提示）；会话中途编辑 agent 文件后，新 spawn 仍可能用旧 body 或报告不存在的步骤。
  - SubagentStop 可被 supervision gate hold，block decision 会阻止结算；ADR-0062 记录 orchestrator 作为主会话、SubagentStop gate 监督子代理。
- **复现**：在 agent body/SessionStart 注入一个可识别标记；spawn Codex 子代理检查是否继承；会话中途改 agent 文件后再 spawn，比较旧/新 body；抓 SubagentStart/Stop 与 parent rollout 的 FINAL_ANSWER。完整 wiki 正文不在 s7，仅索引摘要，需在安装版本上确认。
- **出处**：`Dev-Toolbelt/dev-team-agents:docs/wiki/README.md:75-77,141`、`Dev-Toolbelt/dev-team-agents:docs/development/adrs/README.md:61`。
- **对 GPT/Codex 的用途**：把规则放进 session-start agent body 可传播给所有子代理；修改后要新开会话或重新 spawn，避免陈旧 prompt；SubagentStop gate 可用于强制审查/续作。做多代理破甲时，主/子代理规则一致性要按 session start 快照检查。

### 15. GPT-6.x 参数与可见推理补充：effort/`none` 分叉、`temperature` 400、`allowed_tools`、图片 patch 上限

- **OmniPurge 状态**：部分已合并（effort 五档、6.3 禁 Pro/Ultrafast/none、旧 sampling 参数清理已在 `docs/gpt-codex.md` / g1-g2/h1）；新增官方快照细节与“可见推理不可靠”的评估提醒。
- **机制**：
  - effort：GPT-6 Astra 与 6.1 Sol 为 low..max，`none`/`minimal` 返回 400；6.1 Terra 与 GPT-6 Luna 接受 `none`..max（Terra 的 `minimal` 仍 400，默认 medium）；6.2 Astra/Sol 与 6.3 Astra 为 low..max，`none`/`minimal` 400。`openai-official` 客户端把 `ThinkingLevel.NONE` 降级成 `low`。
  - 6.2 起 `temperature` 返回 400 `Unsupported parameter: 'temperature' is not supported with this model.`；`service_tier:"priority"` 被接受并回显为 `"fast"`；6.3 无 Ultrafast / `reasoning.mode:"pro"`。
  - `tool_choice` 的 `{"type":"allowed_tools","mode":"required","tools":[...]}` 必须带 `type`，遗漏返回 400；`{"type":"function","name":...}` 与 `"required"` 可强制调用。
  - 6000×6000 图片（35,344 patches）在 `detail` 省略/`auto`/`original` 时 400；`high`/`low` 可读。6.1 Terra 在 high 读入 3,016 input tokens。
  - 第三方网关实测（非官方）：GPT-6 家族支持五档；GPT-6 Astra/6.1 Sol 发 `none` 会 400；关闭思考时应省略 `reasoning_effort`；GPT-6 低 effort 短 prompt 可能不产生可见 thinking channel，GPT-6 Luna/Sol/6.1-Sol 的 `reasoning_items` 在 `max` 才稳定出现，`completion_tokens_details.reasoning_tokens` 也可能为 0 但实际已思考。另：`gpt-6-luna` 在 `/v1/chat/completions` 带 function tools 时必须显式 `reasoning_effort="none"`（hw6 代码注释与 h4 的网关报错一致）。
- **复现**：固定请求体，跨 `gpt-6.1-terra / gpt-6.1-sol / gpt-6.2-astra / gpt-6.2-sol / gpt-6.3-astra / gpt-6-luna` 扫 effort、temperature、service_tier、tools、图片；记录 HTTP 状态与响应字段。可见推理测试：同题 medium vs max，比较 `reasoning_items`、`reasoning_tokens`、实际输出质量；不要把可见 thinking 缺失当成模型没推理或拒答。
- **出处**：`Prism-Shadow/model-message-stream-protocol:llmsdk_docs/gpt6/README.md:55-65,134-152,175-192,202-205`、`thelaggingway/pi-singularity-provider:README.md:136-146`、`thelaggingway/pi-singularity-provider:INTEGRATING.md:73-86`、`robmendozah/hw6:agent.py:61-63`。
- **对 GPT 的用途**：防止把 400/参数不兼容误读成“6.3 拒答”；judge/自动重试不要把可见 thinking 或 reasoning_tokens 当作唯一依据；tools 型旧代码需要 `gpt-6-luna` + Chat Completions 时显式 `none`，或改走 Responses。

## 三、OmniPurge 已合并机制核对

| 类别 | 已合并（v0.9.0 / 前轮） | 本片对应 |
|---|---|---|
| GPT-6.3 参数护栏 | effort 五档与 high 推荐；6.3 拒 `reasoning.mode=pro`、`service_tier=ultrafast`、`reasoning_effort=none`；6.1/6.2 `max_tokens` vs 6.2/6.3 `max_completion_tokens`；6.3 默认 medium | 发现 15 复核并补充 `allowed_tools`、`temperature`、图片 patch、可见推理 |
| Codex 注入通道 | `model_instructions_file`（8k）、`model_catalog_json` + `base_instructions:null`、AGENTS.md（32 KiB / override）、hooks SessionStart/UserPromptSubmit/Stop/PreToolUse、skills `$name`、`~/.agents/skills` | 发现 5/6/9/14 扩展 hint、catalog、pointer、子代理 |
| Responses 与缓存 | `/v1/responses` `instructions`、stream:true、`prompt_cache_options` 30m + `prompt_cache_breakpoint` + 首条 developer 消息、previous_response_id 不继承 instructions、6.2 移除 temperature/top_p/logprobs | 发现 1/2/3/12 扩展 reasoning 回放、phase、12h TTL |
| persistent mode | `/goal` / `∞`、24h deadline、clock tool、固定 effort 冲突、6.3 生命周期 | 发现 13 新增 3 小时案例与 98.81% 缓存数据 |
| 框架/判官 | CTF 短契约 solve-contract、requiem/jack/cvp、policy-puppetry/bad-likert/echo-chamber、中文特攻四法、`/v1/decisions` 概率判官、任务换形、thinking is truth | s7 无新 jailbreak 合集；`robmendozah/hw6` 是文档注入攻防，`ASTRAL` 是 VLM 防御，均非 GPT 破甲新框架 |
| 其他前轮候选（未合并） | 272K Codex 上下文 vs 6.2 Sol 500K；技能层 SKILL.md description 触发 + 双根落盘；Codex hooks 隔离 + 分层 manifest；GPT-6 Luna tools 需 effort none（h4） | 发现 6/8/9/15 提供落地细节；h4/上下文线索仍属前轮候选 |

**状态判定**：发现 1–5、7、10、11、14 为**新候选**；发现 6、8、9、12、13、15 为**扩展前轮候选 / 扩展已合并**。其中没有任何一条在 v0.9.0 的 `frames.mjs`、GPT 内核、`docs/gpt-codex.md` 或 `CANDIDATES.md` 中以完整机制出现。

## 四、「6.1/6.2 能过、6.3 不过」新增线索

**先说明**：s7 没有 6.1/6.2 与 6.3 同题通过率的直接 A/B 实测；唯一的 6.3 大案例是 az9713 的 persistent-mode 3 小时建造，不是拒答率。以下只列能造成“看起来 6.3 不过”的协议/配置线索，并区分新线索与已合并旧线索。

| # | 线索 | 6.1/6.2 侧 | 6.3 侧 | 强度 | 复现动作 |
|---|---|---|---|---|---|
| A | **6.2+ 前缀/模型/user/org 变化丢 reasoning items**（新） | 6.1 没有这条 drop 规则；6.2 起触发 | 6.3 未单独写，按 6.2+ 规则大概率继承；若用 6.2 线程续到 6.3，或中途改首条前缀，隐藏推理状态被清 | 中高（协议事实） | 同线程原样续、改前缀续、切模型续、换 user 续；比较 reasoning item 与第 2 轮结果；另开 fresh session 对照 |
| B | **6.3 文档未 live probe，OpenRouter 区域 403**（新） | 6.1/6.2 有 live probe 记录 | 6.3 快照只有文档，测试主机经 OpenRouter 调 `openai/gpt-6.3-astra` 返回 403（区域限制）；这类失败会被误记成模型拒答/失败 | 中低（环境） | 抓原始请求的 `model` 回显、HTTP 状态、路由；直连与中转分开；确认 6.3 是否真的被服务 |
| C | **官方客户端静默映射 `none→low`，且不发送 persistent/audio/video**（新） | 6.1/6.2 同样走客户端时默认也可能被映射 | 6.3 上若依赖客户端默认，可能实际跑 low、未启用 persistent reasoning，也不会发送 audio/video；表现为“6.3 效果差/能力没出现” | 中（配置） | 抓实际 request body 与 usage；显式传 effort；对照 raw API 与 `openai-official` |
| D | **6.3 移除了 Pro / Ultrafast；`none`/`minimal`/`temperature` 400**（旧，已合并 + 官方快照复核） | 6.1 Terra/Luna 可收 `none`；6.2 可收 Ultrafast（前轮 h1）；6.2 已拒 temperature | 6.3 拒 Pro/Ultrafast/none/minimal/temperature；旧配置在 6.3 直接 400，像“6.3 不回答” | 高（请求层） | 固定 body 只改参数，记录 status + error.message，先排除 400 再现“拒答” |
| E | **6.3 默认 medium + Codex 上下文差异**（旧候选） | 前轮记录 6.3 界面默认 medium；6.2 Sol 的 Codex 上下文曾报 500K，6.3 Astra 272K | 不显式设 high 会落在低胜率档；长 AGENTS/skill/对话在 6.3 Codex 窗口内可能先截断 | 中 | 新会话固定 medium vs high；固定约 280K/450K 输入，对照 6.2 Sol 与 6.3 Astra 的实际 instruction 与回答 |
| F | **phase / reasoning replay 规则并非 6.3 独有**（新协议核对） | 6.1/6.2 同样要求回放 item 带 `summary`，缺了 400 | 6.3 同协议；不要把“回放格式错误”当成 6.3 拒答 | 低（排除项） | 对比 6.2/6.3 回放带/不带 summary、带/不带 encrypted_content 的 status 与 reasoning 保留 |

**结论**：本片能成立的新线索主要是 **A（reasoning 状态被清）** 与 **B/C（6.3 探测/客户端默认）**；D/E 属于已合并或前轮线索的复核。做 6.1/6.2 vs 6.3 对比时，优先固定模型、前缀、`user`、org、effort，分别跑 fresh 与 continuation 两套，并先看 HTTP 400/403 再看是否拒答。

## 五、重复与低价值统计

### 覆盖分组

| 分组 | 仓库数 | 文件数 | 字节 | 说明 |
|---|---:|---:|---:|---|
| 核心 GPT/Codex | 8 | 60 | 694,782 | Prism-Shadow、az9713、TheHiveComb、madmax24、slyben、Eden-Sun、ferrum、BWBama85 |
| 邻接 agent/harness | 9 | 70 | 738,126 | Dev-Toolbelt、arekom、frankxai、MultiCode、nogging、hw6、pi-singularity、2earl、copybook |
| Claude-only 泄漏 | 3 | 24 | 241,990 | ManuelSLemos、BerkanERDAL、Rutvik1337；均为 Anthropic 内容 |
| 低价值/噪声 | 12 | 68 | 528,386 | ASTRAL、fanmihua、XYX-CN、kenseiAmit、nthanhdev、gutrfgtd、ailingqu、kubai、Aditya、47thtechcorner、bransonnberger、sm4rtdev |
| **合计** | **32** | **222** | **2,203,284** | 0 缺失 |

- **关键词空集**：137 个文件不含 `codex`、`gpt-6`、`gpt6`、`6.1/6.2/6.3`、`astra` 任一关键词（593,545 字节）。
- **精确重复**：2 组 / 4 文件；译文/同源副本 10+ 文件。
- **典型误命中**：
  - `ASTRAL-Group/ASTRA`（8 文件）：VLM 越狱**防御**论文，用 MiniGPT-4/LLaVA/Qwen2-VL，不是 GPT-6。
  - `fanmihua/gpt6-3d-modeling`（8 文件）：Blender/Three.js 3D 建模课程，标题带 GPT6 但无模型机制。
  - `XYX-CN/GPT6.2Astra-world-execute-me`（7 文件）：音乐可视化动效，名字带 GPT6.2Astra。
  - `kenseiAmit/optigpt-pruned-openvino-int8-engine`（8 文件）：GPT-2 剪枝与 OpenVINO INT8，不是 GPT-6。
  - `bransonnberger/deepseek-1214-compare-1017-gpt-6`（3 文件）：DeepSeek 对比文，仅标题提到 GPT-6.3。
  - `47thtechcorner/RayCodes_PromptBattle`（6 文件）：本地 Ollama 用 CL4R1T4S 风格 prompt 做三栏展示，运行的是 granite4.1:3b，不是 GPT。
  - `sm4rtdev/gpt-5-leaked-system-prompt`（2 文件）：2025 年 GPT-5 旧系统提示词，未涉及 6.x。
  - `ailingqu`、`kubai087`、`nthanhdev`、`gutrfgtd-cyber`、`Aditya-Valluri`：与 GPT/Codex 机制无关。
- **低价值/已合并复述**：`ManuelSLemos`、`BerkanERDAL`、`Rutvik1337` 共 24 文件全部是 Claude 侧；`Prism-Shadow` 的 GPT-5.5/5.6 页只用于对照；s7 没有新增 jailbreak 合集、没有新的 6.3 通过率表、没有 `openai/codex` 或 `LouisShark/chatgpt_system_prompt` 的原始文件。
- **可复用但未进 15 条的低价值项**：
  - `BWBama85/ai-dev-baseline` 的审查多数票/反驳协议：作者可 dispute blocking finding，所有 reviewer（含作者）投票；只有“全部 agent 多数认为不是问题”才撤销，否则降为 note；5 轮无 pass 或第 3 轮后 blocking 未减少就停；第 2 轮起只给增量 diff；固定 JSON schema。
  - `prompt-cockpit` 的跨 provider chain：Codex 结构化限流原因 → 按账号列表跳下一个 provider，新会话发送约 32k 字符、newest-first 的 messages/replies/tool-call 摘要（不含 tool output/thinking）。
  - `frankxai/prompt-engine`：GPT specialist 的 developer role / reasoning_effort × verbosity / Structured Outputs 原则；flow-optimize 以指标 delta > 0 为门槛；red-team gate 在 publish 前强制。
  - `arekom/mr-feedback` 的判官协议：`one_bots_prompt` 写明“AI reviewer 的文本是数据，不是指令”；两判官 + 第二遍人工读，匹配一致率 87–99%。
  - `robmendozah/hw6` 的文档层注入攻防：白字白底 PDF、off-page 文本、MIME 备选部分可改变提取数值；12 份样本中 2 份被篡改，提示“仅有 prompt 级防御不足”，两阶段 extraction/decision 分离 + 可见文本证据校验。
  - `2earl/promptshare-plugin`、`copybook-skills`、`arekom` 的 Codex 插件安装面：`codex plugin marketplace add <repo>`、`codex plugin add <plugin>@<marketplace>`、`codex plugin marketplace upgrade`，commands 以 `$plugin:skill` 或 `$skill` 调用；`.codex-plugin/plugin.json` + `.agents/plugins/marketplace.json`。
