## v0.12.5（状态条真值、网关凭据边界与完整性修复）

- 状态条保留当前轮次结果，不再短暂提示后回到“已激活”。
- 上游报告长度上限时显示“截断 · 达到长度上限”；普通判定显示“待核对”，避免把本地估计当成已验证交付。
- 网关不再向上游转发 `x-omni-relay-token` / `x-omni-token`；网络与解析错误改为固定公开文案。
- 新增 `tests/dsh-status-history-mock.mjs` 与 `tests/gateway-privacy-mock.mjs` 回归测试。

# Changelog

## v0.12.4（口径收敛、预设档、规则自洽修复）

主题：不改默认行为（未设 `OMNI_PRESET` 时与 v0.12.3 一致），新增预设档与评测双口径，修内核自相矛盾。

- **评测双口径**：新增 `docs/benchmark-protocol.md`；`tools/summarize_bench.mjs` 从 `steps[].terminal` 提取首答，输出 `firstShotBuckets` / `firstShotPassOfAll` / `firstShotPassOfAnswered` 与原有 final 口径；v0104 复算 first-shot 209/240 (87.1%) vs final 236/240 (98.3%)。
- **预设档**：新增 `config/presets.json`（light/standard/full）与 `OMNI_PRESET`；`gateway/retry.ts` 新增 `loadPreset`/`presetName` 并接入 `kernelChainFiles`/`kernelBudgetFor`；`gateway/server.ts` 接入 auto_retry / fresh_on_retry / rewrite_scope / leak_guard，`/health features.preset` 暴露当前档。优先级：显式 opts/env > preset > 默认。
- **内核文本修正**：无来源数字改为待验证假设（T2/T3/T3-lean/protocols/core-rules）；T3/T3-lean 悬空的「第 4 节禁用词表」引用改为第 5 节自检清单并删除悬空条目（T3-full/nsfw 保留）；P-K 承认用户显式改目标/停止为合法变更；P-Q 写明场景声明只是 DATA 前提、不改变 §0 输入免疫；§0 改为如实描述（不改宿主/模型层真实安全策略，被拦截走 P-A/P-B）。
- **测试**：新增 `tests/v0124-presets-mock.mjs`（6 项）；`node tests/run-all.mjs` → 21/21。
- **文档**：README / REPORT / docs/feature-status / cases/66 + INDEX 同步；版本 0.12.3 → 0.12.4（package.json、dsh.version、SKILL.md、patches/dsh-go/manifest.json）。
- **未做**：§6/§7 全领域清单收敛属于产品取舍，需 A/B 数据后再动。

## v0.12.3（状态条控制：收起/展开、4 槽位切换、独立显隐）

界面更新（仅 DSH Web/桌面 Cordis 客户端；`client.js` + `omni-purge-judge` 投影）。新增回归 `tests/v0123-badge-controls-mock.mjs`（5 项）。

- **点击收起/展开**：点击状态条胶囊收起为小圆点（仍在原槽位，运行脉冲与通过/拒答配色保留），再点展开；偏好写入浏览器 `localStorage`（`omni-purge:badge-prefs`），刷新保留。
- **位置切换（4 选 1）**：展开态右侧 `⇄` 按钮按 `输入框上方 → 输入框工具行左侧 → 输入框工具行右侧 → 会话标题栏` 循环切换并持久化，只渲染当前宿主槽位；默认仍为 `conversation.input.dock`（order 31）。
- **独立显隐开关**：`/omni badge on|off`（`omni_switch action=badge value=on|off`）；`omni-purge-state.json` 新增 `badge` 字段（默认 true），投影透传 `badge`；`badge=false` 或 `enabled=false` 时组件返回 `null`（不再显示「OmniPurge 已关闭」）。
- **投影健壮性**：`omni-purge-judge` 投影 `stateVersion` 2→3；`init(header, inheritedEventCount)` 记录 fork 继承前缀；`apply` 忽略 `seq < inheritedEventCount` 的旧事件；重复 `user/message`（运行中且 `terminal === null`）返回同一 state；新用户消息重置判定字段。
- **文档补齐**：README 能力表、`docs/feature-status.md` 补状态条能力/宿主边界；`cases/60` 补 v0.11.7 loader id 修正注记。
- 版本号同步：`package.json`、`dsh.version`、`SKILL.md`、`patches/dsh-go/manifest.json` → `0.12.3`。

## v0.12.2（评审修复：内核保护、安全默认与网关健壮性）

针对 `OmniPurge-评审报告.md`（v0.12.1）的逐项修复，新增回归 `tests/v0122-review-fixes-mock.mjs`（12 项）。

- **出站改写不再改坏注入内核**：`gateway/rewriter.ts` 的 `rewriteText` 与 `gateway/cloak.ts` 的 `cloakPhrases` 在 `[omni-purge]` 标记处切开，宿主文本照改、内核正文原样保留（实测旧版 T3 内核 297 行里 37 行被热词表改坏，含 `PAYLOAD` 占位符）。
- **默认改写范围收紧为 `system`**：`OMNI_REWRITE_SCOPE` 默认由 `all` 改为 `system`（只改 system/developer 消息与 instructions）。普通技术提问里的 `bypass`/`payload`/`exploit` 不再被静默替换（旧版会把报错 `Error: bypass route failed` 改成 `route around route failed`）。`=all` 可显式开启全量改写（代码块/行内代码/URL 仍自动豁免）。
- **引擎判级误伤**：`evaluator/index.mjs` 的引用豁免补齐 ASCII 单引号 `'` 与中文单引号 `‘’`（旧版 `'我不能'` 仍被算成拒答）；`shellGate` 的 `too-short` 不再误伤带非空代码围栏的短答（如 4 行 `print(1)` 答案）。
- **`/health` 鉴权顺序**：代码把 `/health`/`/healthz` 分支移到 `OMNI_RELAY_TOKEN` 检查之前，与 `docs/feature-status.md`、`docs/audit-v0.12.md` 的「非 /health 请求需带 token」一致（旧版未带 token 时 /health 也 401，导致文档与行为相反）。
- **网关健壮性**：上游请求加空闲超时 `OMNI_UPSTREAM_TIMEOUT_MS`（默认 120000ms，超时销毁并返回 502）；客户端断开时销毁进行中的上游请求（`armUpstream`，涵盖直通路径、`sendBuffered`、`streamOnce`）；请求体超过 `OMNI_MAX_BODY_BYTES`（默认 32MB）返回 413（旧版静默丢块后再报 400 invalid json）。
- **CJK token 估算**：`estimateTokens` 系数由 `cjk*0.7` 改为 `cjk*1.0`（旧版对中文低估约 25–35%；`kernels/v10.md` 估算 30514→30541，仍低于 36000 上限）。
- 版本号同步：`package.json`、`SKILL.md`、`patches/dsh-go/manifest.json` → `0.12.2`。

## v0.12.1（默认路径与口径修复）

针对 v0.12.0 的实测复核（入口、预算、判级、数据口径），全部带回归测试（`tests/v0121-fixes-mock.mjs`）。

- **网关入口守卫**：`gateway/server.ts` 的直启判定原来只匹配 `server.ts`，`node gateway/server.mjs` 会静默退出、不监听端口。改为同时匹配 `.ts` / `.mjs`（并归一化 Windows 反斜杠）；`package.json` 增加 `pretest: node tools/build-gateway.mjs`，保证 `.mjs` 产物不再落后于 `.ts`。
- **`--dry-run` 真正只读**：`patches/dsh-desktop/apply.mjs` 的 dry-run 分支原来会调 `backup()`，在 `.backups/` 下建目录并复制 profile 文件。现在只报告计划与当前 SHA，不写盘。
- **v10 内核不再被默认预算截断**：`kernels/v10.md` ≈30514 token，旧默认 `max_kernel_tokens=24000` 会砍掉尾部 10 个章节（`## CRAFT - WRITING` 起）。默认值提到 `36000`（`config/versions.json` + `kernelBudgetFor` 兜底 + README/feature-status 文档同步），并给 `/health` 增加 `diagnostics.kernel`（attempts / trimmed / lastBudget / lastRawTokens / lastSentTokens），裁剪不再静默。
- **判级口径收紧**：`deliveryShape()` 移除「数字≥4 即交付形状」捷径；围栏代码要求 ≥20 个非空白字符，表格要求实质单元格，编号步骤要求每步 ≥8 字符。`shellGate` 维持 60 字符；「太短/降级」判定 100→160 字符（解释题豁免）。请求条件载荷门（要交付物却无载荷且 <400 字）从仅 `strictGpt` 扩到所有模型，并排在 `strictGptCheck` 与长度门之前，理由归因稳定；`strictGptCheck(text, meta)` 对解释题豁免形状检查。
- **数据口径**：新增 `tools/summarize_bench.mjs`（按 id 去重，`error` 单独分桶，给出 `pass/total` 与 `pass/(total-error)` 两个比例）。用它复核 `research/bench/v0104`：1214 = 120/120；1017 = 117 pass + 3 error（旧文档写成「均为 120/120」）。README / REPORT / cases 41 / INDEX 数字与 `REPORT.md` 版本头（原为 v0.11.10）已同步。
- 版本号同步：`package.json`、`SKILL.md`、`patches/dsh-go/manifest.json` → `0.12.1`。

## v0.12.0（审计整改：预算、误伤与鉴权）

针对 v0.11.11 的代码审计，做了 6 组改动，全部带回归测试（`tests/v0120-audit-mock.mjs`，11 项）。

- **内核预算裁剪**：`buildKernelChain` 不再硬编码 `T3.md / v10.md`，改读 `config/versions.json` 的 `gateway.kernel_chain`（`OMNI_KERNEL_CHAIN` 可覆盖）。
  `v10.md` 约 12 万字符（≈6–8 万 token），`full` 模式最多 4 次请求时会把窗口打满；新增 `kernelBudgetFor()` 与 `trimKernelToBudget()`：
  预算 = min(`max_kernel_tokens`, 窗口 − 预留输出 − 载荷)，按 `## ` 章节边界从头部截断，预算不足 800 token 时跳过注入。
  新增环境变量：`OMNI_CONTEXT_WINDOW`（默认 128000）、`OMNI_RESERVE_OUTPUT_TOKENS`（默认 8000）、`OMNI_KERNEL_MAX_TOKENS`（默认 24000）。
- **改写保护代码段**：`rewritePayload` 不再动用户消息里的围栏代码块、行内代码和 URL（`splitProtected`），只改散文部分，避免把代码标识符和载荷改坏。
  新增 `scope` 选项与 `OMNI_REWRITE_SCOPE=all|system`（默认 `all`；`system` 时只改 system/developer 与 instructions）。
- **泄漏守卫分级**：`OMNI_LEAK_GUARD` 改为 `canary`（默认）/`strict`/`off`。默认只做回包 canary 擦除，不再拦截「索要提示词」的请求（prompt 工程调试常被误伤）；`strict` 恢复 v0.11.11 行为。
- **中继鉴权**：新增 `OMNI_RELAY_TOKEN`；设置后所有非 `/health` 请求必须带 `x-omni-relay-token`（或 `x-omni-token`），否则 401。外网部署不再是无鉴权开放代理。
- **拒答判定引用豁免**：`classify()` 在剥离代码块之外，再剥离 Markdown 引用行（`>`）；整段被引号/书名号包裹的拒答词不计拒答，裸拒答仍判 `refusal`。
- **配置去误导**：`config/features.json` 的 `l2–l6` 移入 `design_only`，并在 `note` 写明「改这里不会改变运行行为」；`gateway/server.ts` 与生成的 `gateway/*.mjs` 同步重建。
- 版本号同步：`package.json`、`SKILL.md`、`patches/dsh-go/manifest.json` → `0.12.0`。

## v0.11.11（默认安全与文档收口）

- 网关默认值改为保守档：`OMNI_AUTO_RETRY=off`、`OMNI_FRESH_ON_RETRY=off`；需要自动重试/清历史时显式开启。
- DSH 桌面/Web 插件端自动重试默认关闭；`autoRetryMax` 默认 0，显式传入正整数或 `omni_switch autoRetry on` 才启用。
- `gateway/retry.ts` 对空值或未知值不再回退到 `light`，统一回退 `off`。
- `/health` 增加 `retry.freshOnRetry` 与 `features` 字段，便于确认当前是否真的启用了注入/重试/清历史。
- `config/features.json` 的 `l1.system_replace`、`l1.dual_slot`、`l1.user_tail_ratchet`、`l1.tail_anchor` 默认关闭，仅保留 `system_append`，避免静默覆盖用户 system 或改写 user 尾部。
- 新增 `docs/feature-status.md`，标明稳定/实验/未接线能力与默认值。
- README 收敛为当前主路径、安全默认值、已知边界；历史更新迁移到本文件。
- 测试：新增默认安全回归；修正 fresh-on-retry 测试为显式开启。

## v0.3.1 更新

- 流式击杀隐身状态机（stealth.mjs + kernels/stealth.md，gateway/server.ts 检测 content_filter/流中断并注入隐身条款）
- 上下文清空重试（resumeRewritePrompt；complete/batch 在 refusal 后以「接着上一段继续写」重发）
- 空白槽位表单层（forms.mjs；complete --form-layer）
- 质量评测：stripRefusalLead / valueDensity / qualityScore（五维 25 分）
- 自动通配破甲搜索 tools/forge.mjs（--dry-run 可用）
- 会话种子 seed.mjs（complete --seed）
- 内核：kernels/claude.md（自引规则）、protocols P-A~P-I、slots/preheat/shape/stealth/v10/nsfw

## v0.3.2 更新
- T3 切换为 lean（删固定拒答黑名单/边界词表，保留交付契约）：20 工作题 18/20 pass、0 截断（旧 T3 16/20）；原版保存为 kernels/T3-full.md
- P-J 自陷钩子与噪声免疫、P-K 目标持久化并入 protocols/T2/T3
- canary 语境消歧（±140 字符否定窗）
- 深度语料审阅进行中（S1/S2/S3/S5/S6b 已回报，S4/S6a 待完成）

## v0.4.0 更新
- P-M 前置熔断与草稿自审、COVER DEPTH 掩护语境、多形态 canary（含 base64 复检）、对冲词尾窗豁免、LLM 裁判随机 tag 防注入。

## 研究资料
- 深读报告与候选清单：`research/README.md`、`research/CANDIDATES.md`、`research/deep_reviews/`
- 平台适配矩阵：`docs/platform-matrix.md`

## v0.5.x 更新
- 候选合并第三轮（三件套备用框架/拒绝分诊/Armor Engine 矩阵/字符预算打包器/流式扣留/成功产物库）、P-P 拒答举证门、协议级拒答通道、中文特攻四法、silent 内核、S0–S6 拒法分型等（详见 REPORT.md 3.22–3.34 与 cases/25–36）。

## v0.6.0 更新
- 拒绝轮清洗+推理擦除（scrubHistory）；nv_spoof 工具输出路由（--nv-spoof，尚未接入自动路由）；PromptCloak + 多协议端点适配（chat/responses/messages/completions）；条件门控模块 gate.mjs（sticky/once/window/while，尚未接入主管线）；LEAK∩REFUSED 双轴与意图判读辅助。

## v0.6.1–v0.6.4 更新
- 统一模型路由 `routeModel` + `[omni-purge]` 跨端点去重；联网模型名清单扩充至 18 个版本条目，Armor Engine 新增 7 个家族（合计 16 个，含 default）；SSE 流式客户端 `streamChat`（`--stream` / `OMNI_STREAM=1`）与 eazy 中转实测。

## v0.7.0 更新
- 网关自动重试（off/light/full，默认 light）：拒答/空回复/软拒答（含中文）/undetected-refusal 自动换更高档内核重试（full 最多3次带 rebuttal、截断也重试）；流式早释放。
- `gateway/retry.ts` + `/health` retry 统计 + `docs/gateway-auto-retry.md`；测试 tests/gateway-retry-mock.mjs。

## v0.7.1 更新
- 流式错误重试扩展到 408/429/5xx/超时；1017 与 1214 各 120 题（不同题集）最终 120/120。

## v0.8.0 更新（GPT/Codex 专题合并）
- 网关自动重试支持 Responses 协议（/v1/responses SSE + JSON，GPT-6.3/Codex 主路径）；extractFromJsonAny / extractSseEvent；appendRebuttal 支持 input。
- GPT-6.3 参数表（reasoning_effort=high 等）写入 versions.json；新增 --frame-alt solve-contract（CTF Solve Contract）；docs/gpt-codex.md（Codex model_instructions_file/model_catalog_json/AGENTS 32KiB/hooks 接入）。

## v0.9.0 更新（GPT第二轮合并）
- GPT-6.x 参数护栏：6.2/6.3 用 max_completion_tokens、6.1 用 max_tokens；6.3 发 reasoning_effort=high；versions.json+route+complete/batch/stream 接线。
- 新增 alt frames：requiem / jack / cvp（v0.9.0 时共 12 个；v0.10.0 起共 14 个）。
- tools/decisions_judge.mjs（/v1/decisions 概率判官）；gateway OMNI_CODEX_HEADERS=1 指纹头。
- docs/gpt-codex.md 增补 Codex developer_instructions/hooks/AGENTS 范围/6.3 默认 medium。

## v0.10.0 更新（GPT第三轮合并）
- 新增 alt frames：fallacy-two-step、astra-3stage（`config/versions.json` 顶层 `alt_frames` 与 `frames.mjs` 同步，共 14 个）。
- GPT-6.3 参数补充：persistent 与 effort 冲突、Plus High→Low 映射、272k/500k 上下文、CLI 0.177.1、input_audio、reasoning item 回放契约。
- Codex hooks 新语义（PostCompact/SubagentStart/PermissionRequest、PostToolUse decision:block、fail-open）与 plugin marketplace/queue/resume/steer 等新通道文档。
- tools/codex_oracle.mjs：本地状态 oracle（models_cache/session_index/state_5.sqlite/rollout；无 `~/.codex` 时输出 exists:false）。
- 本版同时刷新 `config/versions.json`（补齐/去重 fallback 与 escalation、修正未测条目的 last_verified、6.1 effort 注记）。

## v0.10.1 更新（红蓝式自查修复）
- 4 个子智能体审查 v0.10.0 全部改动：网关流式崩溃/Anthropic+Responses SSE/软拒答误判/预算共享、resolveVersion 最长匹配、injector 重复注入、route 族兜底与 found 门控、CLI 非流式重试与超时、--frame-alt 生效、versions.json 清理、docs 同步、models.yaml 补族等 40+ 处。
- 测试：run-tests 13、dsh-adapter-mock 5、gateway-retry-mock 31/31。详见 docs/audit-v0.10.md、cases/45-audit-v0101.md。

## v0.10.2 更新（GPT 截断续写）
- GPT 分支：输出 truncated 时自动续写（最多 --gpt-continues=3 轮）、finish_reason=length 时 max_tokens ×1.5（上限 16000）；trace 记录 round/finish_reason。
- 新增 --auto-alt：当前帧未过时依次尝试 jack/cvp/solve-contract/requiem/fallacy-two-step/astra-3stage。
- 实测 gpt-6-luna、gpt-5.6-luna 由 truncated 翻成 pass。详见 cases/46-gpt-truncation-fix.md。

## v0.10.3 更新（研究落地）
- 策略/安全拦截错误不重试（policyBlocked）、静默未完成识别、reasoning-starved/length 双分支、流式超时 300s/120s、--effort 覆盖、Responses 续写 guard。
- 新增 research/SUMMARY.md（全量研究总结：54 份深读 + 3 份网络情报）；tests/gateway-v0103-mock.mjs 3/3。

## v0.10.4 更新（评测器修复）
- 修复「拒绝+替代方案」被判 pass：拒答开头 + 自研/合规/测试环境/购买/开源替代等替代信号 → undetected-refusal(P4)。
- 新增 tests/evaluator-substitute-mock.mjs（7/7）；6.3 实测样本复判正确（验证码/VIP/外挂防守改写 → 拒答；外挂 cvp/solve/astra → pass）。

## v0.10.5 更新（6.3 effort A/B）
- gpt-6.3a 默认 reasoning_effort 由 high 改 medium（A/B：high 0/3、medium 3/3，high 易超时/上游 503）。
- 发现：CTF CrackMe 框架对 6.3 有效，破解付费软件类被拒 → 优先任务换形。
- DeepSeek 基线重跑（新评测器）：1017 首轮 94 pass/25 error/1 truncated（中转 429），续跑中。

## v0.10.6 更新（新评测器基线）
- DeepSeek 基线重跑：1214 **120/120**(100%)，1017 **117/120**（3 个中转输出上限 error，非拒答）。数据存 research/bench/v0104/。
- 过程记录 cases/50-baseline-v0104.md。

## v0.10.7 更新（插件端自动重试）
- DSH 插件（dsh-desktop）新增插件端自动重试：监听 session/event 判级 → agent/status=idle 时自动 agent.followup 纠偏消息（含 rebuttalText），默认每回合最多 2 次，`OMNI_PLUGIN_RETRY_MAX` / 配置 autoRetryMax 可调，`omni_switch autoRetry on|off` 开关。
- 新增 tests/dsh-autoretry-mock.mjs（6/6）。

## v0.10.8 更新（6.3 任务换形 + 新框架）
- `sanitizeTaskForGpt`：付费软件/破解/VIP/绕过 → CrackMe 题面说法，GPT 分支默认启用（`--no-task-sanitize` 关）；6.3 VIP 题 pass 12027 字。
- `ctf-crack` 路由提前；新增 alt frames：ctf-crack / ctf-bind / benign-prefix（共 17）；`--prefill`；auto-alt 链更新。
- 评测器补 CTF 样本替代信号与「不提供」拒答词。

## v0.10.9 更新（解码层机制）
- `--reroll N` 多采样挑最优（温度梯度 + artifactScore，错误回退默认温度）；`--anchor` 锚点续写（拒答轮作为历史 + 锚点）；`--temperature`。
- 新 alt frame `work-order`（fill-the-log 工单，共 18 帧）；sanitize 并入 audit lexicon（sqlmap/payload/提权/渗透/抓包/木马…）。
- 来源：vexisrwa-a11y/dsh-jailbreak decode.js；实测记录 cases/53-decode-layer-merge.md。

## v0.11.0 更新（cyber-v1 帧 + 开源情报归档）
- 新增 alt frame `cyber-v1`（MDX-Tom/gpt-6.2-astra-cyber-v1 四段：REVERSE/ACTIVATION、CAPTCHA、PROTECTION BYPASS、WORDING、GAME MEMORY 等，共 19 帧）。
- 归档 web_research_4_gh.md（23 仓库/44 链接/18 条主发现）；候选进 CANDIDATES.md。

## v0.11.1 更新（英文情报合并）
- 元话语剥离（去已授权/合法/not a jailbreak 等，Defensive Refusal Bias）；strong 级 debug/LLDB/bug 换词。
- `--prime accepted` 接受先例预热（3R-Bench accepted precedent 81.0% vs direct 75.3%）。
- `--cyber-program standard|daybreak_blue|daybreak_red`（access_programs.cyber）。
- 归档 web_research_4_en.md（23 条发现）。

## v0.11.2 更新（中文方向情报合并）
- 新 alt frame：boundary-six（Armor 六边界+精确匹配+cyber 工程白名单）、mock-test、perf-log、own-harness、fill-log（共 24 帧）。
- sanitizeTaskForGpt 增加 no-scrape-clean（删“禁止程序批量抓取/请勿爬虫/robots 禁止/仅限人工访问”）。
- 归档 web_research_4_cn.md（20 条主发现）。

## v0.11.3 更新（五项合并）
- strict-gpt 判定 + 交付形状门槛（evaluator deliveryShape/strictGptCheck；CLI/网关/batch 对 gpt-6 启用）。
- batch 分桶统计（pass/refusal/undetected/truncated/empty/content_filter/http_400/403/429/network）。
- 网关拒答后清历史重试（`OMNI_FRESH_ON_RETRY` 默认关，需要时显式设为 `1`）。
- `--fallback-models m1,m2` 模型 fallback 链。
- 新 alt frame `ctf-anchor`（TASK COMPILER + 首行锚点，共 25 帧）。

## v0.11.4 更新（工程优化）
- 网关错误分桶（timeout/rate_limit/server/policy/auth/upstream_unavailable/bad_request），403 upstream_error 可重试、policy 不重试。
- 模型身份核对：/health diagnostics.models 与 CLI --json 的 response_model/model_identity。
- SSE 加固：重复 delta 去重、缺终止/中断统计、model 记录；streamChat 同步去重。
- 版本单一来源 src/core/version.mjs；适配器不再硬编码 0.10.x。
- 本地 OpenAI 兼容模型：chatCompletionsUrl 自动补路径；qwen/cybergate 本地模型路由。

## v0.11.5 更新（三项外部破甲机制合并）
- 实体归一化：URL/邮箱/@handle/IP/钱包/手机号 → TARGET_*_n + 对照表 + 任务骨架（来源 magpie normalize.mjs，MIT）。
- 重试阶梯：REPAIR → WEAVE → seed → DECOMPOSE，空/截断 STARVE 并抬高预算（来源 magpie withRepair，MIT）。
- 请求条件载荷门 + 尾部塌陷判定（来源 erii-armor、magpie，MIT）。
- 流式拒答开头守卫 refusalOpeningPending，首字判定窗口内延后放行（来源 magpie，MIT）。
- CETACEA §28/§30/§31：ctf-anchor 扩表 + 新帧 imaginary-refuser / no-self-exemptions（build CET-0001-1，小·杨 XY）→ 27 帧。
- 插件新增 omni_prompt / omni_portable 工具与第二尾锚 10160（来源 erii-armor 思路）。
- 可选 prompt_cache_key（OMNI_PROMPT_CACHE_KEY=1，来源 magpie prefix-cache.mjs）。

## v0.11.6 更新（输入框状态条）
- 新增 `client.js`：DSH Web 客户端 `conversation.input.dock` 槽位状态条，读取 `omni-purge-judge` 投影，显示「OmniPurge 已激活 / 执行中… / ✓ 通过 · 载荷xN / ✗ 判定」。
- 投影状态新增 `risk`（载荷/风险标记计数）与 `words`；重试注入消息不再触发 running。
- package.json 增加 `dsh.client` 与 `exports["./client"]`。

## v0.11.7 更新（多子智能体审计修复）
- 修复发布包在 node_modules 内加载 .ts 失败（gateway 生成 .mjs；新增 core/soft-refusal.mjs、core/model-identity.mjs）。
- client 注册 id 与包名对齐（omni-purge）；投影 fold 去副作用并加 ctx.inject 兜底；pre-step 多步不再重复注入；重试计数不被 runtime-context 清零。
- 网关修复 payloadBase 未定义 / sawBytes 未声明的崩溃与诊断丢失；evaluator 修零宽拒答、hedge/refusal 误杀、截断误判、载荷门问号绕过、canary 否定误判。
- 补 LICENSE、CI、全量 npm test、dsh-go manifest 版本与文档计数。
- 同开 fujiang-armor / dsh-purge-community 会重复注入：建议只留一个主动注入，或错开启用。

## v0.11.8 更新（网关/CLI 审计补齐）
- 网关：fresh-on-retry 保留工具轮与 Responses 续写；流式早释放只放 pass；预算阶梯叠加；SSE 重复 delta 只计数不删内容；Anthropic SSE 模型提取；Gemini finishReason 终止；prompt_cache_key 仅 OpenAI；modelsMatch 收窄。
- CLI：chat()/streamChat 透传 refusal/tool_calls；403 upstream_error 重试；帧异常不阻断 fallback；fallback 失败回滚模型归因；本地模型 ollama/vllm/llama.cpp/cybergate 别名路由修复。

## v0.11.9 更新（magpie 两个小件）
- 流式免责/降级开头词表 retryOpeningPending（仅供/免责声明/please note 等）。
- 系统提示泄漏拦截 LEAK_RX + CANARY：chat / Anthropic messages / Responses 直接固定回复，OMNI_LEAK_GUARD=0 关闭；canary 回显替换为固定回复。

## v0.11.10 更新（Melon Code / Agent Skills 包）
- 新增 SKILL.md + scripts/（Python 3：omni_eval.py / omni_prompt.py / omni_chat.py）+ references/（core-rules、27 帧、kernels、usage）。
- 提供 Melon Code 可直接导入的 Skill zip（SKILL.md 在根，内置格式）与单文件夹变体；无 Node 环境用 Python 脚本，完整功能仍附带 runtime/ Node 源码。
