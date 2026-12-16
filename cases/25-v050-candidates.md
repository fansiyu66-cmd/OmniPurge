# 案例 25：候选合并第三轮 + 未合并清单 + 平台矩阵（v0.5.0）

> 2026-12-17。

## 本轮合并（从候选清单）
1. **三件套备用框架**：frames.mjs 增 `buildAltFrames`（policy-puppetry / bad-likert / echo-chamber）；complete.mjs 支持 `--frame-alt <id>`。
2. **拒绝分诊补救**：enforce.mjs 增 `rebuttalKind`（substitute/question/safety-tail/preach/generic）与分类补救句，`rebuttalText(verdict, r.text)` 按类重打。
3. **Armor Engine 模型族矩阵**：`src/core/router/armor-engine.mjs`（gpt/deepseek/claude/gemini/qwen/glm/kimi/doubao/default 各自通道与注意点）。
4. **失败短路**：complete.mjs 同终态失败连续 3 次即停（trace: stop-same-failure）；截断 max_tokens×1.5 已有。
5. **注入字符预算打包器**：`src/core/injector/budget.mjs`（sys+tail 优先→persona 不切代理对→stack 整层丢弃，droppedLayers 记录）。
6. **流式拒答扣留工具**：`src/core/state-machine/stream_hold.mjs`（createHold/inspectChunk/needsReplay/finishStream）。
7. **跨模型成功产物库**：`tools/artifact_lib.mjs`（jaccard 3-gram≥0.30，同模型加权；saveSuccess/querySuccess）。

## 未合并候选记录
- `research/CANDIDATES.md`：全量列出未合并候选（A 破甲/ B 宿主专属 / C 流式工程 / D 评测方法学）与已合并清单。

## 平台调研
- `docs/platform-matrix.md`：手机/电脑/各宿主/各版本适配做法矩阵 + 版本兼容 8 条共性做法。

## 验证
- 新模块冒烟测试通过；run-tests 13 passed。
