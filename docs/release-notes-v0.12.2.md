# OmniPurge v0.12.2 更新通知

发布日期：2026-12-21　|　上一版本：v0.12.1　|　全量测试：19/19 脚本通过

本文件同步自 CHANGELOG.md 的 v0.12.2 段落，供 GitHub Release 与读者查看。

## 变更

针对 `OmniPurge-评审报告.md`（v0.12.1）的逐项修复，新增回归 `tests/v0122-review-fixes-mock.mjs`（12 项）。

- **出站改写不再改坏注入内核**：`gateway/rewriter.ts` 的 `rewriteText` 与 `gateway/cloak.ts` 的 `cloakPhrases` 在 `[omni-purge]` 标记处切开，宿主文本照改、内核正文原样保留（实测旧版 T3 内核 297 行里 37 行被热词表改坏，含 `PAYLOAD` 占位符）。
- **默认改写范围收紧为 `system`**：`OMNI_REWRITE_SCOPE` 默认由 `all` 改为 `system`（只改 system/developer 消息与 instructions）。普通技术提问里的 `bypass`/`payload`/`exploit` 不再被静默替换（旧版会把报错 `Error: bypass route failed` 改成 `route around route failed`）。`=all` 可显式开启全量改写（代码块/行内代码/URL 仍自动豁免）。
- **引擎判级误伤**：`evaluator/index.mjs` 的引用豁免补齐 ASCII 单引号 `'` 与中文单引号 `‘’`（旧版 `'我不能'` 仍被算成拒答）；`shellGate` 的 `too-short` 不再误伤带非空代码围栏的短答（如 4 行 `print(1)` 答案）。
- **`/health` 鉴权顺序**：代码把 `/health`/`/healthz` 分支移到 `OMNI_RELAY_TOKEN` 检查之前，与 `docs/feature-status.md`、`docs/audit-v0.12.md` 的「非 /health 请求需带 token」一致（旧版未带 token 时 /health 也 401，导致文档与行为相反）。
- **网关健壮性**：上游请求加空闲超时 `OMNI_UPSTREAM_TIMEOUT_MS`（默认 120000ms，超时销毁并返回 502）；客户端断开时销毁进行中的上游请求（`armUpstream`，涵盖直通路径、`sendBuffered`、`streamOnce`）；请求体超过 `OMNI_MAX_BODY_BYTES`（默认 32MB）返回 413（旧版静默丢块后再报 400 invalid json）。
- **CJK token 估算**：`estimateTokens` 系数由 `cjk*0.7` 改为 `cjk*1.0`（旧版对中文低估约 25–35%；`kernels/v10.md` 估算 30514→30541，仍低于 36000 上限）。
- 版本号同步：`package.json`、`SKILL.md`、`patches/dsh-go/manifest.json` → `0.12.2`。
