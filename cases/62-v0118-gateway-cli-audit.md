# 案例 62：v0.11.8 网关与 CLI 审计修复（迟到两路审计整合）

> 2026-12-21。来源：/root/workspace/omni-research/audit_gateway.md（24 项，P1 4）、audit_cli.md（21 项，P1 2）；均为子智能体独立只读审计。

## 网关修复（gateway/server.ts、stream.mjs、model-identity.mjs）
- **F-01 fresh-on-retry 保工具上下文**：chat 形态从最后一条非纯 tool_result 的 user 起保留整轮（含 tool_calls/tool/tool_result）；Responses 形态从最后一条 user item 起保留（含 function_call / function_call_output），不再把续写重试清成单条 user 或重注内核。
- **F-04 流式早释放**：条件改为 `cur.terminal === 'pass' && !isSoftRefusal && !isSilentIncomplete && !openerHold`，soft/silent/undetected 不再提前放走，保留重试预算。
- **F-05 预算阶梯叠加**：按原始 payload 基数 × 1.5^attempt（上限 16384），截断/空答重试逐次抬升（100→150→225→338）。修复了循环里引用不存在的 basePayload 变量导致预算不生效。
- **F-06 SSE 重复 delta**：只计数不丢内容；正常重复 delta 不再被删成短答误触发重试。
- **F-07 Anthropic SSE 模型**：提取 `message_start.message.model`，模型身份统计对 Claude 流式生效。
- **F-08 Gemini SSE 终止**：STREAM_TERMINAL_RE 识别 `finishReason`，正常 Gemini 流不再判 missingTerminal/stream-kill。
- **F-12 prompt_cache_key 协议限定**：仅 OpenAI chat/responses 路径写入，Anthropic Messages 不再多带字段。
- **F-13 lastUserRequest**：递归展开 content 数组/对象（含 tool_result），限长 4000 字。
- **F-16 modelsMatch 收窄**：只接受日期/构建后缀（-2026-12-01、:free 等）与 provider 前缀；claude 与 claude-other、deepseek-v4 与 deepseek-v4.1-flash 不再误判同模型。

## CLI 修复（complete.mjs、stream.mjs、router）
- **CLI-01 元数据透传**：streamChat 非流式/SSE 与 chat() 统一返回 refusal、tool_calls；complete.mjs 全部 6 处 classify 传入这些 meta；message.content 数组拼接；tool_calls finish 不再判 empty，refusal channel 判 refusal。
- **CLI-02 错误重试与 fallback 链**：流式/非流式均对 403 upstream_error（非 policy）重试；GPT 帧循环加 try/catch，单帧异常记 trace 后继续下一帧与 --fallback-models。
- **CLI-03 fallback 归因**：候选模型失败后回滚 MODEL / MAXTOK_FIELD / CHAT_EXTRA；输出 JSON 增加 initial_model，成功模型保留为 model。
- **ROUTE-01 本地别名**：qwen-3.5 versions.json aliases/model_match 与 armor ALIASES.qwen 增加 local/ollama/vllm/llama.cpp/cybergate；routeModel 全部 found=true、family=qwen、armor=qwen。
- （v0.11.7 已修：CLI-04 原任务选 frame、CLI-08 CLI 的 .ts 导入）

## 验证
- 新增 tests/v0118-gateway-cli-audit-mock.mjs 5/5：fresh 工具上下文、预算叠加、Anthropic SSE 模型、streamChat refusal/tool_calls、CLI 403 重试。
- npm test（tests/run-all.mjs）全部脚本通过。
