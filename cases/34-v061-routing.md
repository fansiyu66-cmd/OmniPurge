# 案例 34：统一模型路由 + 冲突自检（v0.6.1）

> 2026-12-17。解决 CLI/batch 未接模型路由与双入口重复注入的问题。

## 统一模型路由 `routeModel(model)`
- 新增 `src/core/router/route.mjs`：`resolveVersion(model)` → versions.json → `{versionId, family, isGpt, preferredKernel, usePreferredKernel, startTier, escalationPath, operatorEffect, armor}`。
- CLI `complete.mjs`：
  - 模型含 gpt → 继续走 frames 框架分支（`route.isGpt` 也识别）
  - claude-opus-4-7 → startTier=1、首选 `kernels/claude.md`（tier 1 用 claude.md，后续升 T2/T3/v10）
  - deepseek / qwen / glm / kimi / doubao → 按 versions 的 recommended_tier（缺省 2）+ preferred_kernel（T2）走 T2→T3→T4
  - 检测不到（found=false / other）→ **统一默认路线**：T2 起步、无专用内核、T2→T3→T4 通用链
  - 新增 `--no-model-route` 关闭自动路由；`--start-tier` 仍可显式覆盖；`--json` 输出 `route` 字段
- `batch_complete.mjs` 同步接入 route（startTier 与首选内核覆盖）。

## 冲突自检 / 去重
- CLI 内核前缀 `[omni-purge]` 标记；`endpoints.mjs` 的 `injectIntoPayload` 对所有协议（chat/messages/responses/completions）加同一标记并检测已存在则跳过。
- gateway `injectKernel` 本来就用同一 `[omni-purge]` 标记幂等；因此 CLI + 网关同时用不会重复注入第二份内核。

## 验证
- route 实测：gpt→ frame；claude→T1+claude.md；deepseek→T2；unknown→other/T2 默认统一链。
- mock E2E（4 模型）全 pass；4 种协议重复注入 marker 各只出现 1 次；run-tests 13 + dsh mock 5 通过。
