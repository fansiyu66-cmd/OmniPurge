# 案例 58：v0.11.4 工程优化（错误分类 / SSE / 模型身份 / 版本统一 / 本地模型路由）

> 2026-12-20。目标：提高稳定性与可观测性，不改模型策略。

## 1. 结构化错误分类（gateway/diagnostics.ts 新增）

- `classifyHttpError(status, body)`：408→timeout，429→rate_limit，5xx→server，400/422→policy(策略拦截)/upstream_unavailable/bad_request，401→auth，403→policy/upstream_unavailable/auth，404→not_found。
- 修掉旧问题：6.3 中转把 `403 upstream_error 服务暂时不可用` 当鉴权错误不重试 → 现在归 `upstream_unavailable` 且可重试；`access_program_not_enabled` / `content can't be shown` 归 policy 且不重试。
- `classifyNetworkError(err)`：区分 timeout 与 network。
- `/health` 新增 `diagnostics.errors` 各桶计数。

## 2. 模型身份核对

- `checkModelIdentity(requested, actual)` / `modelsMatch`：允许日期后缀、@ 版本、provider/ 前缀差异。
- 网关统计 `diagnostics.models`：requests / reported / mismatched / lastRequested / lastActual / lastMatch。
- CLI `--json` 输出新增 `response_model` 与 `model_identity`（来自响应回显，不再是请求值）。

## 3. SSE 流式加固

- `extractSseEvent` 流式解析：记录响应 model（含 `response.model`）；连续完全相同的 ≥12 字符 delta 去重（修 gpt-5.6-luna 长输出重复片段）。
- `streamChat`：同样去重并返回 `model`、`dedupedChunks`。
- 网关 `diagnostics.stream`：total / aborted / missingTerminal / duplicateDeltas（含非重试透传路径）。

## 4. 版本单一来源

- 新增 `src/core/version.mjs`：从 package.json 读 `VERSION`。
- `dsh-go` 版本 0.10.0 → VERSION；`dsh-desktop` 版本 0.10.7 → VERSION；`/health` 返回 version。

## 5. 本地 OpenAI 兼容模型兼容

- `complete.mjs` 的 `chatCompletionsUrl()`：--base 传 `http://host:port` 时自动补 `/v1/chat/completions`，传 `/v1` 时只补 `/chat/completions`。
- `config/versions.json` qwen-3.5 的 model_match 增加：qwen3.8-27b / -rvn / -rvn-q4、qwen4-35b-a3b-sc117、cybergate、qwen2.5-7b-abliterated、qwen2.5-vl-7b-abliterated。
- `config/models.yaml` 新增 `local` 模型组（family qwen，别名 local/ollama/vllm/llama.cpp/cybergate）；routeModel 返回 found=true、maxTokensField=null、reasoningEffort=null（不套 GPT 参数）。

## 6. 测试

- 新增 `tests/v0114-engineering-mock.mjs` 9/9：错误分桶、403 upstream 重试、网络错误分类、模型身份、版本一致、本地模型路由、网关 /health 诊断、SSE 去重与缺终止、streamChat 去重。
- 回归：run-tests 13、evaluator-substitute 7/7、strict-gpt 4/4、gpt-frames 7/7、dsh-adapter 5/5、dsh-autoretry 6/6、gateway-retry 31/31、gateway-v0103 3/3、gateway-fresh 5/5。
