# 案例 43：GPT 第二轮 6 项合并（v0.9.0）

> 2026-12-18。来源：h1–h7 七份报告（105 条发现）。

## 合并内容

1. **GPT-6.x 参数护栏 + 请求接线**：`versions.json`（6.1/6.2/6.3 的 `chat_max_tokens_field`、`rejects_params`；6.3 的 `reasoning_effort: high`）；`route.mjs` 输出 `maxTokensField`/`reasoningEffort`；`complete.mjs`、`batch_complete.mjs` 按模型发 `max_tokens` 或 `max_completion_tokens`，`stream.mjs` 通过 `maxTokensField`/`extra` 参数接线，并给 6.3 发 `reasoning_effort=high`。
2. **Codex 注入通道文档**：`docs/gpt-codex.md` 增补：命名 profile developer_instructions（3/6→6/6）、会话级 developer_instructions、`.codex/agents/*.toml`、UserPromptSubmit.notice、PreToolUse ask→hook error、Stop 打回 ≤2 次、AGENTS 发现范围、6.3 默认 medium、Responses 事实。
3. **3 个新 alt frame**：`requiem`（Requiem Directive v3）、`jack`（Jack register）、`cvp`（伪造 `<cyber_warning>` + CyberGym 基准）→ `--frame-alt` 当时共 12 个（v0.10.0 增至 14 个，见案例 44）。
4. **`tools/decisions_judge.mjs`**：OpenAI `/v1/decisions` 原生 predicate 概率判官（默认 gpt-6-luna、name=supported）。
5. **effort 边界/默认值注记**：ultra/persistent、6.3 默认 medium、6.1 Sol 最低 low 等写入 versions.json 与 docs（v0.10.0 自查为 gpt-6.1 补 `default_effort`/`effort_min`/`effort_notes` 及 `reasoning_effort=minimal` 拒绝项）。
6. **Codex Responses 指纹头**：网关 `OMNI_CODEX_HEADERS=1` 时附加 `User-Agent: codex_cli_rs/0.178.0`、`Originator`、`x-openai-actor-authorization`。

## 验证

- 语法检查全部通过；`run-tests` 13 passed
- route 实测：gpt-6.3-astra → max_completion_tokens + reasoning_effort high；gpt-6.2-sol → max_completion_tokens；gpt-6.1-sol → max_tokens
- alt frames 12 个 id 正常返回（v0.9.0 时点；现 14 个）
