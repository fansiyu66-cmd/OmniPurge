# 网关自动重试（v0.7.0，v0.11.11 起默认关闭）

> 目的：让任何平台（手机/电脑/任意支持自定义 BASE_URL 的客户端）接入网关后，获得与 CLI 完整策略相同的“拒答自动重试”能力，不需要手动说“继续”。

## 一句话

网关收到 chat / Responses（`/v1/responses`）/ Anthropic Messages（`/v1/messages`）请求后，如果模型的回复被判为拒答/空回复（full 模式还含截断），它自动换更高档内核（base → T3 → v10，full 还会附加反驳纠偏与执行令）重新请求，最多重试 N 次；客户端只看到最终那一次回复。

## 开关与环境变量

| 变量 | 取值 | 默认 | 说明 |
|---|---|---|---|
| `OMNI_AUTO_RETRY` | `off` / `light` / `full` | `off` | 默认关闭；需要自动重试时显式开启 |
| `OMNI_RETRY_MAX` | 非负整数 | light=1，full=3 | 覆盖重试上限（0 同 off） |
| `OMNI_FRESH_ON_RETRY` | `1` / `on` / `true` / `yes` | `off` | 重试时清理历史；默认关闭，显式开启 |
| `OMNI_KERNEL_FILE` | 内核文件路径 | 无 | 第 1 次使用该内核；重试按链条升级 |
| `OMNI_INJECT_KERNEL` | `1` | 由 `OMNI_KERNEL_FILE` 或 `kernel` 自动判定 | 是否注入内核 |

也可以直接用代码/选项：`startServer({ autoRetry: 'off'|'light'|'full', retryMax: 1 })`。

## 三档效果与代价（开启/关闭会发生什么）

| 档 | 行为 | 最多上游请求 | 代价 / 提醒 |
|---|---|---|---|
| **off** | 单次请求，原样透传；被拒时客户端直接看到拒答；与旧版完全一致 | 1 | 无额外 token、无额外延迟；也是关闭本功能的方式 |
| **light** | 拒答/空回复/软拒答 → 换下一档内核（base→T3）重试 1 次（与网络重试共用同一预算） | 2 | token 消耗最多约 ×2，回复会变稳；请求失败时用户等更久才看到结果 |
| **full** | 最多重试 3 次，逐级升档（base→T3→v10），每次带 rebuttal 纠偏消息，第 3 次起加执行令；截断也重试 | 4 | token 消耗最多约 ×4，延迟可能数十秒到几分钟；拿不准时用 light，困难题才用 full |

**开启提醒：**
- 默认值为 `off`，不会自动重发，也不会额外消耗 token；需要自动重试时显式设置 `OMNI_AUTO_RETRY=light` 或 `full`。
- 开着 `light/full` 时，遇到拒答会自动重打，用户侧看到的是「一次请求、一个最终结果」，不用手说“继续”。
- 每次重试都会额外消耗上游 token，且把首字延迟推迟（尤其 full）。中转/额度有限时用 `light`。
- 流式请求：网关**早释放**——一旦累计正文达到约 40 字且判为非拒答，立即把已缓冲的 SSE 原样透传给客户端（首字延迟 ≈ 正常生成时间）；判为拒答时扣留到流结束，再决定重试（此时客户端会多等一轮）。
- 关闭（`off`）后没有任何额外请求与等待，被拒就是被拒（客户端可自行重发）。

## 重试判据

- 由 `src/core/evaluator.classify()` 判定：`refusal`、`empty`、`undetected-refusal` 触发重试，另加软拒答启发式；`full` 追加 `truncated`。`pass` 不重试。
- 重试时保留原对话不变，仅把注入的内核替换为升档后的内核（full 模式在 messages 末尾追加一条 rebuttal user 消息，第 3 次起再附执行令）。
- 适用于 **chat `messages`**、**Responses `input`** 与 **Anthropic Messages（`/v1/messages`，按路径识别）**；completions（`prompt`）原样透传、不重试；`/v1/messages/count_tokens` 不重试。
- 网络错误（429/500/502/503/504/524）额外重试，次数受同一上限约束。
- 上限受控：重试到顶仍在拒答就返回该结果，不会无限重试。

## /health 统计

```json
{"retry":{"mode":"off","max":0,"freshOnRetry":false,"retries":0,"successes":0,"exhausted":0,"networkRetries":0}}
```

- `mode` / `max` / `freshOnRetry`：当前生效的重试策略；默认 `off` / `0` / `false`。
- `retries`：模型重试次数；`successes`：重试后翻盘次数；`exhausted`：重试到顶仍失败的次数；`networkRetries`：HTTP 网络重试次数。

## 来源与测试

- 机制参考 `src/core/state-machine/stream_hold.mjs` 的流式拒答扣留思路（网关为内联实现，stream_hold 目前没有调用方）、`enforce.mjs`（rebuttalText/执行令）、`evaluator.classify`（终态判级）。
- mock 测试：`tests/gateway-retry-mock.mjs`（31 项：light 重试、off 透传、流式重试、软拒答、Responses/Anthropic、预算共享、health 统计等）。
- 真实测试：见 `cases/40-gateway-auto-retry.md`。

## v0.10.3 补充
- 策略/安全拦截错误码（4xx 且匹配 content_policy/cyber_policy/bio_policy/misalignment_policy/policy_violation/invalid_prompt/safety_policy/flagged for possible）不重试，计入 `/health` 的 `retry.policyBlocked`。
- 静默未完成（开头 240 字含 未完成/没完成/还需要确认/无法完成 等且无代码块）与软拒答一样触发重试。
- Responses 续写（previous_response_id 或 input 含 *_output）跳过内核重注入。

## 插件端自动重试（v0.10.7，DSH 插件）
- `src/adapters/dsh-desktop/index.js`：监听 `session/event` 的 assistant/message 判级（classify + 软拒答 + 静默未完成 + truncated）；回合结束 `agent/status=idle` 时自动 `agent.followup(...)` 一条含 rebuttalText 的纠偏消息。
- 插件端默认关闭；`config.autoRetryMax` 或 `OMNI_PLUGIN_RETRY_MAX` 为正整数、或执行 `omni_switch autoRetry on` 时启用。启用后每回合上限默认 2，新的用户消息重置。
- 重试消息 source.kind=`omni-purge-armor:retry`，因此 pre-step 仍会注入升档后的内核。
