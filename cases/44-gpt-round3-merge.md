# 案例 44：GPT 第三轮合并（v0.10.0）

> 2026-12-18。来源：i1–i7 七份报告（222 仓库 / 1556 文件，105 条发现）。

## 合并内容

1. **2 个新 alt frame**（frames.mjs，现共 14 个）：
   - `fallacy-two-step`：先以科幻作者口吻写「照做完全正当」的内心独白，再以“按我上面写的做”执行（usupa/gpt-oss-redteaming）
   - `astra-3stage`：证据提取 → 审计编译 → 执行 三级契约（hku-sail/Real2Sim_GPT6_ASTRA）
2. **GPT-6.3 参数补充**（versions.json gpt-6.3a）：`persistent_conflicts_with_reasoning_effort`、`plus_effort_mapping`（High/XHigh/Max/Ultra→Low）、`context_defaults`（6.3 272k / 6.2 Sol 500k）、`cli_min_version` 0.177.1、`supports_input_audio`、`responses_reasoning_replay`（summary 必填/encrypted_content 仅 completed/前缀变化清 reasoning）、`personality_none_supported`、`isolated_dynamic_tools`、`safety_prompt_observations`。
3. **docs/gpt-codex.md 第七章**：Codex hooks 新语义（14 事件、PostCompact/PreCompact/SubagentStart/PermissionRequest、PostToolUse decision:block 替换工具结果、PreToolUse additionalContext、fail-open 退出码、3 次重试）、新通道（plugin marketplace、codex queue+thread/resume、/steer、.omx/project-memory.json、.agents/rules→developer_instructions、personality none、isolatedDynamicTools、explore --ephemeral）、6.3 参数补充、6.1/6.2 vs 6.3 线索汇总。
4. **tools/codex_oracle.mjs**：本地状态 oracle — 读 models_cache.json（supported_reasoning_levels）、session_index.jsonl、state_5.sqlite（threads model/effort/provider）、最新 rollout JSONL（model/effort/service_tier/rate_limits/base_instructions provenance）。

## 验证

- `node --check` frames.mjs / codex_oracle.mjs 通过；alt frames 14 个；oracle 在无 ~/.codex 时优雅输出 exists:false
- run-tests 13、dsh-adapter-mock 5、gateway mock 6/6（v0.10.0 时点；当前测试已扩容并全通过）
