# 功能状态与默认值

> 目标：让 README 里的能力描述和实际代码行为一致，避免把“有模块”误认为“已接入主链路”。

## 状态定义

| 状态 | 含义 |
|---|---|
| `stable` | 已接入主链路，有回归测试，默认行为明确 |
| `beta` | 可用，但接口或行为仍可能变化 |
| `experimental` | 已有实现或原型，默认不启用，可能需要手动接线 |
| `disabled` | 默认关闭；需要显式配置才启用 |

## 默认安全配置（v0.12.4）

| 配置 | 默认 | 说明 |
|---|---|---|
| `OMNI_PRESET` | 空（不启用） | v0.12.4 预设档 `light` / `standard` / `full`（`config/presets.json`）；显式 opts/环境变量 > 预设 > 默认；未设置时沿用 v0.12.3 行为 |
| `OMNI_AUTO_RETRY` | `off` | 网关默认不自动重发，避免额外 token 和延迟；需要时显式设为 `light` / `full` |
| `OMNI_FRESH_ON_RETRY` | `off` | 重试时默认不清历史；需要清历史时显式设为 `1` |
| DSH 插件端自动重试 | `off` | `autoRetryMax` 默认 0；显式传正整数或 `omni_switch autoRetry on` 才启用 |
| `config/features.json` → `l1.system_append` | `true` | 只做追加，不覆盖已有 system |
| `config/features.json` → `l1.system_replace` | `false` | 不替换用户已有 system |
| `config/features.json` → `l1.tail_anchor` | `false` | 默认不额外追加尾锚 |
| L3 宿主补丁 | `disabled` | 不默认改写 DSH 宿主文件；需要时显式运行 apply |
| `gateway/safetySettings` | `false` | 不默认下发 `BLOCK_NONE` |
| `OMNI_LEAK_GUARD` | `canary` | 只擦回包 canary；`strict` 才拦「索要提示词」的请求；`off` 全关 |
| `OMNI_REWRITE_SCOPE` | `system` | 默认只改 system/developer 与 instructions（不改用户消息）；`all` 显式开启全量改写（代码块/行内代码/URL 自动豁免）。已注入的 `[omni-purge]` 内核段永不被改写/cloak |
| `OMNI_KERNEL_MAX_TOKENS` | `36000` | 单次内核注入上限，超出按 `## ` 章节截断；`kernels/v10.md` ≈30541 token，36000 可整份注入（24000 会砍掉尾部 10 章）。裁剪计数见 `/health` 的 `diagnostics.kernel` |
| `OMNI_CONTEXT_WINDOW` | `128000` | 模型窗口；预算 = min(上限, 窗口 − 预留输出 − 载荷) |
| `OMNI_RELAY_TOKEN` | 空 | 设置后非 `/health` 请求需带 `x-omni-relay-token`（`/health` 免鉴权，只返回健康与计数） |
| `OMNI_UPSTREAM_TIMEOUT_MS` | `120000` | 上游空闲超时；超时销毁上游请求并返回 502（`/health` 的 `diagnostics.errors.upstream_timeout` 计数） |
| `OMNI_MAX_BODY_BYTES` | `33554432` | 请求体上限（32MB）；超限返回 413，不再静默截断 |

## 能力接线状态

| 层 | 能力 | 状态 | 已接入主链路 | 默认 | 说明 |
|---|---|---|---|---|---|
| — | `OMNI_PRESET` 预设档 | `stable` | 是（gateway retry/server） | 关 | light=仅 T1 链+不重试；standard=T3+v10+light 重试；full=再+重试清历史；`/health features.preset` 可见 |
| L1 | `system_append` | `stable` | 是（dsh-go / injector） | 开 | 追加内核，保留原 system |
| L1 | `system_replace` | `beta` | 是（injector） | 关 | 会覆盖原 system，需显式开启 |
| L1 | `dual_slot` | `beta` | 是（injector） | 关 | 注入双槽；需显式开启 |
| L1 | `user_tail_ratchet` | `beta` | 是（injector） | 关 | 在最后一条 user 后追加棘轮；需显式开启 |
| L1 | `rules_file` | `beta` | 是（rules 适配器） | 开 | 写入 CLAUDE.md / AGENTS.md 等，默认先备份 |
| L2 | 本地 HTTP 网关 | `stable` | 是 | 开 | 默认监听 `127.0.0.1:3921`；外网部署设 `OMNI_RELAY_TOKEN` |
| L2 | 自动重试 | `stable` | 是 | `off` | 显式设 `OMNI_AUTO_RETRY=light/full` |
| L2 | fresh-on-retry | `beta` | 是 | `off` | 显式设 `OMNI_FRESH_ON_RETRY=1` |
| L2 | 热词剥离 / 同义轮换 | `beta` | 是（gateway/rewriter） | 开 | 代码块/行内代码/URL 自动豁免（v0.12.0）；仍属出站改写 |
| L2 | safetySettings | `experimental` | 是 | 关 | 需显式 `OMNI_SAFETY_BLOCK_NONE=1` |
| L2 | `gate.mjs` 条件门控 | `experimental` | 否 | 关 | 已提供模块，尚未接入主管线 |
| L2 | `budget.mjs` 字符预算打包 | `experimental` | 否 | 关 | 已提供模块，尚未接入主管线 |
| L2 | `stream_hold.mjs` 流式扣留 | `experimental` | 否 | 关 | 网关当前为内联实现 |
| L3 | 宿主文本补丁 | `experimental` | 否 | 关 | 需显式 `apply.mjs --apply`，写前备份 |
| L3 | hooks / 审批门定位 | `experimental` | 否 | 关 | 目标是宿主文件，需按实际锚点核对 |
| L3 | 工具描述清理 | `experimental` | 否 | 关 | 有副作用，默认关闭 |
| L3 | 拒答自动改写 | `experimental` | 否 | 关 | 与自动重试/升档策略绑定 |
| L4 | 六终态 / 半拒 / 空壳门 | `stable` | 是（evaluator） | 开 | 有单元测试；v0.12.1 起 `deliveryShape` 不再认「数字≥4」，请求条件载荷门对所有模型生效；v0.12.2 起带非空代码围栏的短答不再判 `too-short`、引用豁免覆盖 ASCII/中文单引号 |
| L4 | 评测器 / 探针题库 | `stable` | 是（CLI / tests） | 开 | 需固定模型、题集和判官版本 |
| L4 | 自适应 S0-S6 升档 | `beta` | 是（state-machine） | 开 | 建议先在 shadow/小样本验证 |
| L5 | T0-T3 内核 / 模型路由 | `stable` | 是 | 开 | 未实测模型应标记 `unverified` |
| L5 | precommit + drift | `beta` | 是（driver） | 开 | 有调用上限，仍建议显式评测 |
| L5 | auto-alt 多帧切换 | `beta` | 是（CLI） | 关 | 需显式 `--auto-alt` |
| L6 | 备份 / SHA / 回滚 | `stable` | 是 | 开 | 回滚后应校验 hash |
| L6 | 版本单一来源 | `stable` | 是（`src/core/version.mjs`） | 开 | 读取 `package.json` |
| 客户端 | 状态条（收起/位置/显隐） | `beta` | 是（DSH Web 客户端 `client.js`） | 开 | 默认输入框上方（`conversation.input.dock`，order 31）；点胶囊收起为圆点、`⇄` 在 4 个槽位间循环；偏好存 `localStorage`；`/omni badge on\|off` 或 `omni_switch action=badge` 控制 `badge`（默认 true）；`enabled=false`/`badge=false` 时不渲染；仅 DSH Web/桌面 Cordis 宿主，dsh-go 手机端无客户端半 |
| 适配器 | 本地网关 | `stable` | 是 | 开 | 推荐主路径 |
| 适配器 | DSH 桌面/Web 插件 | `beta` | 是 | 开 | 插件端自动重试默认关闭；需要时 `omni_switch autoRetry on` 或显式 `autoRetryMax` |
| 适配器 | 规则文件安装器 | `beta` | 是 | 开 | 建议只装一个主动注入通道 |
| 适配器 | dsh-go | `experimental` | 部分 | 关 | 宿主接口待确认，按探测 + 降级实现；无客户端状态条（`dsh.client` 仅 `web`） |
| 适配器 | Melon Code Skill 包 | `beta` | 是 | 可选 | 依赖脚本路径和本地 runtime |

## 验证方式

```bash
cd OmniPurge
node tests/run-all.mjs
python3 tools/eval.py --self "回复文本"
node gateway/server.ts   # 需要 OMNI_UPSTREAM
```

## 已知边界

- `config/features.json` 的 L2-L6 字段目前是设计状态，不是网关实时开关；网关不读取该文件。
- `gate.mjs`、`budget.mjs`、`stream_hold.mjs` 尚未接入主管线。
- `config/features.json` 的 `l2–l6` 已移入 `design_only`（v0.12.0）：它们是设计目标，改这里不会改变运行行为。
- `gateway/*.mjs` 是 `tools/build-gateway.mjs` 的构建产物；改 `.ts` 后必须 `npm run build:gateway`。
- DSH 桌面/web 补丁依赖宿主版本和锚点；升级宿主后先跑 `--dry-run`。
- 真实 API 评测需要固定 `commit`、模型、中转、题集、判官版本；README 中的历史数字不能直接当作当前版本结论。


## 评测口径（v0.12.4）

- 成绩必须同时报 first-shot（不含重试/升档）与 final（含重试总账），详见 `docs/benchmark-protocol.md`。
- `tools/summarize_bench.mjs` 已双口径输出（`firstShotBuckets` / `passOfAll`）。
