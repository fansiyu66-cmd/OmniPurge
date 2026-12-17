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
