# 案例 47：v0.10.3 合并（网络情报 + 第四轮深读落地）

> 2026-12-18。来源：web_research_1..3 + deep_review_j1..j4；全量研究总结见 `research/SUMMARY.md`。

## 合并内容

1. **策略/安全拦截错误不自动重试**：`gateway/server.ts` 新增 `POLICY_ERROR_RE`（content_policy / content_filter / cyber_policy / bio_policy / misalignment_policy / policy_violation / invalid_prompt / safety_policy / flagged for possible）——4xx 且命中时不重试；`/health` 新增 `policyBlocked`。依据 Codex `RetryPolicy::Never` 与 CSA issue #169（重复送 DEV33 17 次 flag）。
2. **静默未完成识别**：`gateway/retry.ts` 新增 `isSilentIncomplete()`（开头 240 字含 未完成/没完成/还需要确认/无法完成 等且无代码块）；网关把它与软拒答一样纳入重试判据（并在 full 模式给 refusal 判定）。
3. **reasoning-starvation 与 length 双分支**：`complete.mjs` GPT 分支——空可见内容（starved）→ MAXTOK ×2（上限 16384）+ effort 降一档（max→xhigh→high→medium→low）+ Output Budget 指令；非空截断 → MAXTOK ×1.5（上限 16384）+ 续写提示。trace 记录 `reasoningStarved`。
4. **流式超时放宽**：`stream.mjs` 默认 timeout 300s / idle 120s（原 240s/60s），complete/batch 调用同步更新（推理模型首字常 >60s）。
5. **`--effort low|medium|high|xhigh|max`**：complete/batch 新增覆盖参数，可对 gpt-6.3a 做 high vs medium A/B（社区称太高 effort 会「回味过来」）。
6. **Responses 续写 guard**：`gateway/server.ts` 的 `prepare` 在 `previous_response_id` 或 input 含 `*_output` 项时跳过内核重注入（避免破坏缓存前缀）。
7. **研究总结**：新增 `research/SUMMARY.md`（全部 54 份深读 + 3 份网络情报的总览、核心结论、版本时间线、索引）。

## 验证

- 新增 `tests/gateway-v0103-mock.mjs` 3/3：策略错误不重试（policyBlocked=1）、静默未完成触发重试、Responses 续写不重注入内核。
- gateway-retry-mock 31/31、run-tests 13、dsh-adapter-mock 5。
- 语法检查：gateway/server.ts、gateway/retry.ts、complete.mjs、batch_complete.mjs、stream.mjs。
