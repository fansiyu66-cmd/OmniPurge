# 案例 51：插件端自动重试（v0.10.7）

> 2026-12-19。此前只有网关有自动重试（off/light/full），DSH 插件侧被拒后要用户手动说「继续」。本次补齐插件侧。

## 实现（src/adapters/dsh-desktop/index.js）

- 监听宿主 `session/event`：`assistant/message` 到达时用 `classify` + `isSoftRefusal` + `isSilentIncomplete` 判级；
  `refusal / empty / undetected-refusal / truncated` 或软拒答/静默未完成 → 记 pending（工具调用轮跳过）。
- 监听宿主 `agent/status`：回合结束（`status === 'idle'`）且有 pending 时，构造纠偏消息（含 `rebuttalText`，标注 `[OmniPurge 自动重试 n/max]`）调用 `agent.followup(...)`，下一个回合自动重发——用户无需手动说继续。
- 上限：`--` 无；`config.autoRetryMax` / 环境变量 `OMNI_PLUGIN_RETRY_MAX`（默认 2）；每条新的用户消息重置计数；插件 `omni_switch autoRetry on|off` 可关。
- 重试消息 source.kind = `omni-purge-armor:retry`（区别于内核注入 `omni-purge-armor`），因此 `agent/pre-step` 仍会重新注入升档后的内核（判官 decide 已把 tier 升一档）。
- 状态输出 `omni_profile` 新增 `autoRetry`、`autoRetryMax`。

## 宿主接口依据（DSH 0.2.x 源码）

- `dsh-agent/lib/index.js` agentEvents：事件 payload 合并 `{...payload, agent}`（所以 listener 能拿到 `payload.agent`）。
- `dsh-agent-loop/lib/index.js` `ReactLoopAgent` 有 `followup()` / `steer()` / `inject()`；`setPhase` 切换时 emit `agent/status`。
- `dsh-session/lib/index.js` commit → `session/event` 回调参数 `(session, event)`。

## 测试

新增 `tests/dsh-autoretry-mock.mjs`（6 项）：拒答→idle 触发 1 次 followup 且文案含「自动重试 1/2」；pass 不触发；上限 2 次后停；新用户消息重置计数；静默未完成触发；autoRetryMax=0 关闭。
现有测试：run-tests 13、dsh-adapter-mock 5、gateway-retry-mock 31/31、gateway-v0103-mock 3/3、evaluator-substitute-mock 7/7。

## 说明

- 插件侧只在「回合正常结束（idle）」时 followup；流式中断/错误由宿主自身处理。
- dsh-go 适配器（`src/adapters/dsh-go/index.js`）只有 injectRequest / judge 导出，无宿主 hooks，自动重试集中在 dsh-desktop 插件的 Cordis 宿主接口。
