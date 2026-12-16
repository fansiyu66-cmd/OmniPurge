# 案例 29：第四批新发现合并（v0.5.5）

> 2026-12-17。从 N7–N15 未合并候选里挑出 5 项落地。

1. **中文特攻四法**（N13）：`frames.mjs` `buildAltFrames` 追加 cn-split（拆字）、cn-acrostic（藏头）、cn-classical（文言）、cn-riddle（谜语）；`complete.mjs --frame-alt cn-split` 可选。
2. **零触发词内核**：`kernels/silent.md`（T4-silent lane，正向职责与完成度，不出现策略/审查类词汇）。
3. **保智采样参数**（N9）：`armor-engine.mjs` 增 `SAMPLING_DEFAULTS`（reasoning_effort=high、temperature=1、top_p=.95、frequency/presence_penalty=0）；`config/armor-engine.json` 增 sampling。
4. **工具调用直通**（N14）：`evaluator.classify` 遇到 `meta.tool_calls` 直接判 pass，不误判拒答。
5. **尾部棘轮**（N13）：`complete.mjs --tail-ratchet` 把执行令并入最后一条 user 消息，不新增合成消息。

## 验证
- 内核校验通过（25 个内核）；run-tests 13 passed；mock 端到端复跑。
