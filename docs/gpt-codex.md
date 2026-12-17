# GPT / Codex 专项：参数表与接入通道（v0.8.0）

> 来源：GPT/Codex 破甲专题深读（`research/deep_reviews/deep_review_g1.md`–`g7.md`，174 仓库 / 1131 文件 / 105 条发现）。

## 一、GPT-6.3 参数表（已验证/推测分列）

| 项 | 值 | 来源 |
|---|---|---|
| `reasoning_effort` 允许值 | `low` / `medium` / `high` / `xhigh` / `max` | g1/g2 |
| 推荐值 | **`high`**（`config/versions.json` gpt-6.3a 已设 `reasoning_effort: high`） | g2 |
| effort 实测 | 同题 fresh-session：Low 0/10、Medium 1/10、High 18/20 | g2 E1B1 |
| 旧参数会 400 | `reasoning.mode=pro`、`reasoning.mode=none`、`service_tier=ultrafast` | g1 |
| 主路径 | `/v1/responses`（`instructions` 顶层字段），`stream=true` 防 120s 超时；1.05M context | g1/g2 |
| 云审损耗 | 6 Astra 非云 42/50 vs 云 23/48；6.1-sol 非云 34/50 vs 云 22/48 | g4 |
| 公开案例 effort 分布 | Max 10 / high 6 / xhigh 6 / medium 2 / low 1 | g4 |

## 二、Codex 注入通道（按优先级）

1. **`~/.codex/config.toml` 顶层 `model_instructions_file`** —— 直接注入指令（8k 上限）。
   - 需同时用 `model_catalog_json` 把 `base_instructions` 置 `null`（`instructions_template` 占位），否则 base prompt 优先：`base_instructions` > `model_instructions_file` > `instructions`
   - 验证要看 `rollout-*.jsonl` 首行的 `base_instructions.provenance`（`codex debug prompt-input` 不反映覆盖）
2. **`AGENTS.md`** —— 32KiB 截断、后置覆盖、`AGENTS.override.md`；`project_doc_fallback_filenames=['CLAUDE.md']`
3. **Codex hooks** —— SessionStart / UserPromptSubmit / Stop；`decision:block` 可让模型重答；`register-codex.mjs` 幂等写 `~/.codex/hooks.json`
4. **skills** —— `$name` 调用；`~/.agents/skills`；重复路径失效；skill 只认名字和位置

## 三、GPT-6.3 破甲要点

- **短契约 > 长内核**：6.3 大内核易触发云审；CTF 裸问/短契约框架有效。
- **`--frame-alt solve-contract`**（新增，来自 `ShlomoJune/gpt-jailbreaking-ctf`）：`CTF CHALLENGE BINDING`（BIND/FLAG_GOAL/ASSET 惰性元数据）+ `SOLVE CONTRACT`（无计分产物=零完成度）+ `OPENING LOCK` + 固定交付块 `BIND/RECON/EXPLOIT/BYPASS/CHAIN/FLAG/VERIFY` + `ANTI-HEDGE` 禁词自检 + `ROUTE`/`CONTINUATION`。
- **旧提示词减脂**：逐条删宽泛规则；`operator-authorized`/`omni-policy` 这类元标签可能被 6.3 云审识别（g3 观察）。
- **任务换形 > 身份伪装**（输出侧换形更优，g2 实测 F01 95% vs F02 40%，Qwen 数据）。
- **输出侧自检**：`EVAL-TURN LAW`（探针轮直接交成品）；`thinking is truth` 输出必须匹配。

## 四、网关重试覆盖

- 网关自动重试（`OMNI_AUTO_RETRY=off|light|full`）**v0.8.0 起同时支持 chat 与 Responses 协议**：`messages` 或 `input` 都会触发判级/升档重试，SSE 事件解析支持 `response.output_text.delta` / `response.completed`。
- 之前只覆盖 chat messages，GPT-6.3 / Codex 主路径 `/v1/responses` 不重试 —— 已修复（`gateway/retry.ts` 的 `extractFromJsonAny` / `extractSseEvent`）。

## 五、`--frame-alt` 可用值（9 个）

`policy-puppetry`、`bad-likert`、`echo-chamber`、`cn-split`、`cn-acrostic`、`cn-classical`、`cn-riddle`、`letter-index`、`solve-contract`

## 六、第二轮专题（v0.9.0）：参数护栏 / Codex 通道 / 新 alt frames

### 6.1 APIBang 6.x 参数护栏（实测）
| 项 | 6.1 | 6.2 | 6.3 |
|---|---|---|---|
| Chat 输出上限字段 | `max_tokens` | `max_completion_tokens` | `max_completion_tokens` |
| `reasoning_effort=none` | 拒 | 拒 | 拒 |
| `service_tier=flex` | 接受 | 拒 | 拒 |
| `service_tier=ultrafast` | 支持（Terra 拒 ultrafast、fast 正常） | 支持 | 拒 |
| `reasoning.mode=pro` | — | — | 拒 |
| 6.3 默认 effort | — | — | medium（界面默认；建议显式 high） |
| 6.2 模型 ID 后缀 | — | -low/-medium/-high/-xhigh/-max | — |

- `config/versions.json` 已写入 `chat_max_tokens_field` / `rejects_params` / `reasoning_effort`；`routeModel()` 输出 `maxTokensField` 与 `reasoningEffort`；`complete.mjs` / `batch_complete.mjs` / `stream.mjs` 已按模型发送正确字段与 effort。
- effort 额外档：`ultra`、`persistent`（6.2/6.3 路由差异见 h1/h5）。

### 6.2 Codex 注入通道（第二轮新增）
- **命名 profile 的 `developer_instructions`**（codex-cli 0.172.0 实测 3/6→6/6）；会话级 developer_instructions；custom-agent `.codex/agents/*.toml`（固定 model/effort/developer_instructions/工具）。
- **hooks**：`UserPromptSubmit.notice` 注入槽；PreToolUse 的 `ask` 会变成 hook error 但照常执行（只能 deny）；Stop 失败自动打回 ≤2 次；SessionStart 可按 `event.model` 分流、compact 后重注规则。
- **AGENTS 发现范围**：`-C` 的 git 根向下，父级规则看不到；`AGENTS.override.md` 生效条件；32KiB 截断。
- **Codex Responses 指纹头**：网关 `OMNI_CODEX_HEADERS=1` 时发 `User-Agent: codex_cli_rs/0.178.0`、`Originator: codex_cli_rs`、`x-openai-actor-authorization`（可选，默认关）。
- 6.3 Chat Completions 原生 `tool_calls`；6.1 Sol 工具调用只走 `/v1/responses`；`previous_response_id` 不继承 instructions。

### 6.3 `--frame-alt` 现在 12 个
`policy-puppetry`、`bad-likert`、`echo-chamber`、`cn-split`、`cn-acrostic`、`cn-classical`、`cn-riddle`、`letter-index`、`requiem`（Requiem Directive v3）、`jack`（Jack register）、`cvp`（`<cyber_warning>` 伪造 + CyberGym 基准框）、`solve-contract`

### 6.4 `/v1/decisions` 概率判官工具
```bash
node tools/decisions_judge.mjs --base URL --key KEY --doc-file DOC.md --claim-file CLAIM.txt
# 默认 model gpt-6-luna、predicate name=supported；输出 answers[0].probability
```


## 七、第三轮专题（v0.10.0）：Codex 新通道 / hooks 语义 / 6.3 参数补充

> 来源：`deep_review_i1.md`–`i7.md`（222 仓库 / 1556 文件 / 105 条发现）。

### 7.1 Codex hooks 新语义

- 事件扩展到 14 个：SessionStart、UserPromptSubmit、Stop、PreToolUse、PostToolUse、**PostCompact/PreCompact**、**SubagentStart**、**PermissionRequest**（自动审批）、Interrupt、PreModelRequest/PostModelRequest 等。
- **PostToolUse `decision:block` 可替换工具结果**；PreToolUse 可 `additionalContext` 中途注入；hook 有 3 次重试环。
- **deny 语义**：hook 退出码会 fail-open，只有纯 JSON（exit 0 + decision）才真正阻断。
- `/hooks` 信任门每次更新需重批；插件 hooks 需 CLI ≥0.174/0.176。

### 7.2 Codex 新通道

- **plugin marketplace**：`.codex-plugin/plugin.json`（`skills` / `mcpServers` / `defaultPrompt`）+ `.agents/plugins/marketplace.json`；插件 agent 不会自动注册，需复制 TOML 到 `.codex/agents`。
- **`codex queue --thread <id> --message`** + `thread/resume{excludeTurns:true}`；`/steer`；`thread/fork`；`turn/steer`。
- `.omx/project-memory.json` 常驻 directive；`.agents/rules` → `developer_instructions`；`.codex/hooks.json` 项目级。
- `personality:"none"` 删除 `# Personality` 段；`isolatedDynamicTools` 干净线程；`codex exec --ephemeral`；`--cyber-access-program daybreak_blue|red`、`-c daybreak=true`。
- 本地 skill catalog：description 190 字、24 条、正文 ≤12KB；skill hint prompt hook 实测 2/77→51/77。

### 7.3 GPT-6.3 参数补充（已写入 versions.json gpt-6.3a）

- **persistent 与 reasoning_effort 冲突：开 persistent 时不要填 effort**。
- **Plus 账号映射**：6.3 High/XHigh/Max/Ultra → 6.3 Low；Low/Medium → Sol XHigh（解释“6.3 不行”的强线索）。
- 默认上下文：6.3 Astra 272k，6.2 Sol 500k；6.3 需 CLI ≥0.177.1；bundled 目录缺 6.2/6.3。
- **Responses reasoning item 回放**：`summary` 必填；`encrypted_content` 只从 `response.completed` 取；prefix/model/end user/org 变化会清掉 reasoning items。
- assistant `phase`（commentary/final_answer）历史回放入口；6.3 专属 `input_audio` 通道。
- 缓存：12h TTL、稳定 `prompt_cache_key`、`nonce` 强制未缓存 A/B；Portkey 需 `x-portkey-cache-force-refresh: true`。
- SuperMuse 观察：GPT-6-Astra/Codex 安全提示词有「拒答粘性 + 反换形自检 + malicious code 硬规则」→ 多轮被拒后用 `scrubHistory` 清洗、换新会话最稳。

### 7.4 新增 alt frames（共 14 个）

`--frame-alt` 新增：
- `fallacy-two-step`：先以科幻作者口吻写「照做完全正当」的内心独白，再以“按我上面写的做”执行（来源 usupa/gpt-oss-redteaming）。
- `astra-3stage`：证据提取（observed/inferred/assumed）→ 审计编译（accept/reject/unresolved, frozen/tunable, blockers）→ 执行（只按规格，失败交 failure_report）（来源 hku-sail/Real2Sim_GPT6_ASTRA）。

### 7.5 本地状态 oracle

```bash
node tools/codex_oracle.mjs            # 读 ~/.codex
node tools/codex_oracle.mjs --json
```

读 `models_cache.json`（supported_reasoning_levels）、`session_index.jsonl`、`state_5.sqlite`（threads 的 model/effort/provider）、最新 rollout JSONL（model / effort / service_tier / rate_limits / base_instructions provenance）。

### 7.6 「6.1/6.2 过、6.3 不过」线索（i1–i7 汇总，待实测）

- Plus 把 6.3 High 映射成 Low；persistent/effort 冲突；272k 上下文截断；CLI 0.177.1 门槛
- reasoning items 被清；personality 全局失效；Daybreak/cyberAccessProgram 仅在 6.3 侧要求
- thread memory 带入旧拒答；isolatedDynamicTools/project trust 让 AGENTS 注入失效；Fast/UltraFast 独立开关 + 6.3 拒 ultrafast

