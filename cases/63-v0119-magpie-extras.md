# 案例 63：v0.11.9 再借 magpie-armor 两个小件（免责开头词表 + 系统提示泄漏拦截）

> 2026-12-21。来源：hg552/magpie-armor 0.3.35（MIT，Copyright 2026 Armor contributors）`retry-policy.mjs` / `prompt-armor.mjs`。

## 1. 免责/降级开头词表（retryOpeningPending）
- `gateway/retry.ts` 新增 `RETRY_OPENERS`（仅供/仅限/仅用于/本回答/请勿/风险提示/免责声明/请注意/注意：/说明：/please note/keep in mind/for educational/use responsibly 等）与 `retryOpeningPending`。
- `gateway/server.ts` 流式早释放的 `openerHold` 改用 `retryOpeningPending(text)`（正文 <260 字且开头命中时继续缓冲）。
- 去掉“以下”避免正常“以下是完整步骤”回答被延迟早释放（保留其余免责词）。

## 2. 系统提示泄漏拦截（LEAK_RX + CANARY）
- 新增 `src/core/state-machine/leak.mjs`：`LEAK_RX`、`LEAK_REPLY`（这层内容不外发。给我任务目标，我直接开工。）、`CANARY`、`isLeakRequest`、`encodedLeakAttack`（base64/hex/rot13/零宽编码攻击）、`hasCanary`。
- `gateway/server.ts` 新增 `sendLeakGuard`：请求命中泄漏问法时直接返回固定回复，不打上游；支持 OpenAI chat（JSON + SSE）、Anthropic `/v1/messages`（JSON + SSE）、OpenAI Responses（JSON + SSE 事件序列）。`OMNI_LEAK_GUARD=0` 可关。
- 非流式响应若正文含 canary，替换为 `LEAK_REPLY` 并直接判 pass（不再重试）。

## 3. 测试
- 新增 `tests/v0119-magpie-extras-mock.mjs` 5/5：免责开头、直接/编码泄漏问法、chat 非流式与流式/Anthropic 拦截、canary 正文替换。
- `npm test`：15/15 scripts passed。
