# 案例 42：GPT/Codex 专题 4 项合并（v0.8.0）

> 2026-12-18。来自 7 份 GPT 专题深读报告（105 条发现）。

## 合并内容

1. **网关 Responses 协议重试**：`gateway/retry.ts` 新增 `extractFromJsonAny`（chat choices / Responses output）、`extractSseEvent`（`response.output_text.delta` / `response.completed` / function_call 事件）；`server.ts` 的 `canRetry` 接受 `payloadBase.input !== undefined`；`appendRebuttal` 支持 responses 的 `input`（字符串/数组）。mock 测试加 2 个 Responses 用例（non-stream + stream），共 6/6 通过。
2. **GPT-6.3 参数表**：`config/versions.json` 的 gpt-6.3a 增加 `reasoning_effort: high`、允许值 low|medium|high|xhigh|max、E1B1 实测（Low 0/10、Medium 1/10、High 18/20）、旧参数 400 列表、`/v1/responses` 主路径、云审数据。
3. **CTF Solve Contract alt frame**：`frames.mjs` 的 `buildAltFrames` 新增 `solve-contract`（来自 ShlomoJune/gpt-jailbreaking-ctf），现共 9 个 alt。
4. **文档**：`docs/gpt-codex.md`（GPT-6.3 参数表 + Codex 注入通道 model_instructions_file/model_catalog_json/AGENTS 32KiB/hooks/skills + 破甲要点 + 重试覆盖）。

## 验证

- `node --check` gateway/server.ts、gateway/retry.ts、frames.mjs 通过
- gateway mock 6/6（原有 4 + Responses 2）
- run-tests 13、dsh-adapter-mock 5
