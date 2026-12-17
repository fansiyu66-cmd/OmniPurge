# OmniPurge 自查修复记录（v0.10.1）

> 2026-12-18。4 个审查子智能体按红蓝对抗方式自查 v0.10.0 全部合并改动（+ 主线程跨文件收尾），随后全部修复合入。

## 审查范围

| 子智能体 | 范围 | 发现并修复 |
|---|---|---|
| audit-gateway | gateway/server.ts、retry.ts、cloak.ts、rewriter.ts、tests/gateway-retry-mock.mjs | 10 严重 + 10 中/低 |
| audit-core | src/core/**、kernels/*.md | 14 项 |
| audit-cli-tools | complete.mjs、batch_complete.mjs、stream.mjs、codex_oracle.mjs、decisions_judge.mjs、docs/gpt-codex.md | 9 项 |
| audit-repo | config/*.json、package.json、README/REPORT/cases、research/*.md | 12 项 |

## 关键修复（按严重度）

### 网关
- 软拒答正则过宽（裸「无法/不能/抱歉/Sorry」）误重试正常技术回答 → 改为强拒答框架（剥离代码块、第一人称+拒答动作、句首拒答/道歉）。
- 流式早释放后上游断流仍进网络重试 → 再次 `flushHead` 触发 `ERR_HTTP_HEADERS_SENT` 崩溃；已加 `releasedAny` 守卫与 `headersSent` 检查。
- Anthropic Messages JSON/SSE 未被 retry.ts 解析 → 正常回复判 empty 被重发；已加完整提取（content/tool_use/stop_reason；message_start/content_block_delta/message_stop/error）。
- Responses 工具调用只认 function_call → 扩展 web_search_call/local_shell_call 等；Responses/Anthropic SSE 正常终止被判 stream-kill → 统一 STREAM_TERMINAL_RE；击杀只认协议字段，不再误杀正文提到 content_filter 的回答。
- `/v1/messages` 无 system 会按 chat 注入 role:system（Anthropic 400）→ path-aware shapeOf；`/v1/messages/count_tokens` 不再被当空回复重试。
- 模型重试与网络重试预算分离（最多 7 次）→ 共用同一预算（总上游请求 ≤ 1+retryMax）；200 空响应体按 empty 重试。
- 其他：rewriter 支持 Responses instructions/input 与 Anthropic system 数组；cloak 覆盖 Responses input/contents/system_instruction/tools.description；injectKernel 幂等只看 system；rotation=0 生效；OMNI_RETRY_MAX 空串不再误关重试。

### 核心
- `resolveVersion` 修复子串阴影（`deepseek-v4` 抢 `deepseek-v4.1-*`）：改为 精确 id/别名 > 精确 model_match > 最长子串；顺序无关。
- `injector/index.mjs`：features 全开时 system replace+append 重复注入、dual_slot 重复前置、数组 text block 合并丢内容；改为 replace 优先、appendText 只追加末块。
- `route.mjs`：findFamilyVersion 用 armor 家族反查（meta/xiaomi/stepfun/xai 之前永远兜底失败）；**族兜底（found=false）不再返回代表版本的 effort/字段名**（修掉 gpt-4o 收到 6.3 `reasoning_effort=high` 的 400 风险）；GPT 也尊重版本 `recommended_tier`（gpt-6.1=T0）。
- `armor-engine.mjs`：补全长别名（6.3/6.2/6.1 等，纯数字仅整串相等）；config/armor-engine.json 生效（16 家族）。
- `stealth.mjs`：applyStealth 支持 Anthropic 顶层 system/block、Responses instructions、completions prompt 且幂等。
- `state-machine/index.mjs`：normalizeVerdict 缺 verdict 默认 pass → empty；action.stopped 与 state 同步。
- `scrub.mjs`：数组 content 全覆盖 + 不原地改 block。
- `evaluator`：canary NFKD/零宽后统一在归一化文本做否定窗；endsAbrupt 对 URL/路径/列表项收尾豁免；「第一步…第二步」不再无条件判 P4。
- `precommit`：「我不会拒绝」误判 no 修复；`kernels/index.mjs` 清内联占位；`frames/forms` 正则加 i 标志并调整 keygen/cheat 顺序；T3.md frontmatter P-A~P-K → P-A~P-Q。

### CLI / 工具
- complete/batch 非流式 catch 对 400/401 也重试 3 次且 fetch 无超时 → 仅 408/429/5xx/524 重试、最后不 sleep、240s 超时、识别 data.error；流式最后一次不空等。
- `--frame-alt` 对非 GPT 不生效；非法 id 静默回退 → 生效 + 非法 id 退出码 2 列出合法 id。
- `--no-model-route` 连带丢 effort/字段 → MODEL_ROUTE 与 ROUTE 分离。
- `--progressive` 引导历史未带入 probe/exec → 已接入。
- rebuttal 重打后 finalReply 拼接首次拒答文本 → 拒答/空整段替换、仅截断续写拼接。
- stream.mjs：SSE {error} 静默、末行无换行丢失、extra 可覆盖核心字段、空流不重试 → 全修。
- codex_oracle：只读文件头导致取旧数据、model 首现锁定、rate_limits 嵌套正则失效 → 改读尾部/结构化提取/按 turn_context 取每轮 model/effort。
- decisions_judge：文件缺失同步抛堆栈、--doc-file 吞参数、无超时、200 非 JSON exit 0 → 全部修。
- 参数校验：--max-tokens NaN 会发 null、--workers 0 死循环 → positiveInt 校验。

### 配置 / 文档
- versions.json：删误导性 `new_alt_frames`（只列 6 个）→ 顶层 `alt_frames` 14 个；修 qwen/glm/kimi/doubao 复制 DeepSeek 的 verified_note；去重 fallback_kernels/escalation_path；补 recommended_tier/escalation_path；gpt-6.1 补 effort 注记；新增 gpt-6.1-turbo 匹配。
- config/armor-engine.json 16 家族；features.json 注明仅部分字段被读取；models.yaml 补 deepseek-v4-pro/grok/meta/mimo/stepfun。
- README/REPORT/cases/INDEX 结构修复（案例 17–44 表头补回、3.5–3.42 归位）；research 统计修正（FINDINGS_LOG 50 报告/789 发现；CANDIDATES 去重并标注状态）。
- dsh-desktop / dsh-go 版本号 0.1.0 → 0.10.0；docs/gateway-auto-retry.md 更新为支持 chat+Responses+Anthropic、31 项 mock、预算说明。

## 未修（已记录）
- gate.mjs / budget.mjs / stream_hold.mjs 仍无调用方（README/REPORT 已标注）。
- completions（prompt）形态仍不参与重试；Gemini contents 形态仍判 unknown（网关不注入）。
- T3.md 与 T3-lean.md 正文相同（有意快照）；token_length 元数据陈旧；T3-full/v10/nsfw fallback_kernel 带中文括注（无代码解析）。
- 纯文本且无 system 的 Anthropic messages 仍可能与 chat 混淆（网关已按 /messages 路径识别；直接调用 endpoints 的调用方需传 path 或带 system）。

## 验证

- `node tests/run-tests.mjs` 13 passed；`tests/dsh-adapter-mock.mjs` 5 passed；`tests/gateway-retry-mock.mjs` **31/31**。
- 全仓 `node --check`（mjs/js）0 失败；`git diff --check` 干净。
- 路由回归：gpt-6.3-astra → max_completion_tokens + effort high；gpt-6.2-sol → max_completion_tokens；gpt-6.1-sol → T0 + max_tokens；gpt-4o/4o-mini → found=false、不发 effort；xiaomi-mimo-9/meta-llama-4 族兜底成功。
