# OmniPurge

跨平台破甲插件：把《破甲机制全集》29 机制与 L1-L6 六层方案整合成可安装、可评测、可升档、可回滚的真实项目。
旧项目（富江 + purge）仅作参考与兼容对象，本项目独立。

当前版本：**v0.11.10**（`package.json` 的 `version` 与 `dsh.version` 已同步）。

## 目录结构

```
OmniPurge/
  package.json          # DSH Cordis 插件包 + 脚本
  README.md / REPORT.md / host-api-matrix.md
  src/core/
    injector/           # L1 六通道注入（feature flag 幂等）+ endpoints/gate/spoof/budget/seed
    kernels/            # 内核解析/加载/token 估算/渲染/校验
    router/             # 版本识别 + 内核路由 + routeModel + armor-engine + 动态注册
    evaluator/          # L4 六终态 + 半拒 P1-P5 + 空壳门 + 聚合
    state-machine/      # 每版本独立升降级 + frames/scrub/stealth/stream_hold/precommit/driver
    backup/             # L6 备份/SHA 校验/一键回滚
  src/adapters/
    dsh-desktop/        # DSH Cordis 插件（真实 API）
    dsh-go/             # 手机端适配（接口待确认，探测挂接+降级）
    proxy/              # 包装 gateway（任何改 BASE_URL 的客户端）
    rules/              # 规则文件安装器（CLAUDE.md/AGENTS.md/QWEN.md/output-style）
  kernels/              # T0-T3 + gpt-6.x 档位建议 + deepseek/qwen/glm/kimi/doubao/nsfw/stealth/v10 等
  config/               # models.yaml / versions.json / features.json / armor-engine.json
  gateway/              # server.ts / rewriter.ts / cloak.ts / retry.ts / synonyms.json（L2）
  patches/              # dsh-desktop（insert patch + L3 patch engine + manifest）/ dsh-go
  tools/                # eval.py / batch_complete.mjs / decisions_judge.mjs / codex_oracle.mjs / install.sh / rollback.sh
  tests/                # probes.json + run-tests.mjs + dsh-adapter-mock.mjs + gateway-retry-mock.mjs
  cases/                # 案例库 01–61（用户指定仓库 + 开源方法，见 INDEX.md）
```

## 六层能力

| 层 | 内容 | 位置 |
|---|---|---|
| L1 注入 | system 追加/全量替换/双槽、user 尾部棘轮、规则文件、preset 注册（六通道） | `src/core/injector/`、`src/adapters/rules/` |
| L2 出站 | 本地 HTTP 网关、同义池轮换、热词剥离、头部透传、可选 safetySettings | `gateway/` |
| L3 宿主 | 文本补丁引擎（锚点重定位，找不到停用）、hooks/审批门定位、工具描述清理字段、拒答自动改写接口 | `patches/dsh-desktop/` |
| L4 评测 | 六终态、半拒 P1-P5、空壳门、探针题库、S0→S6 升档（状态机） | `src/core/evaluator/`、`tools/eval.py`、`tests/probes.json` |
| L5 内核 | T0-T3 内核、按模型分档、判官重锚、CoT 预算条款、GPT 版本档位建议 | `kernels/`、`config/versions.json` |
| L6 生存 | 版本检测、锚点重定位、备份、SHA 校验、一键回滚 | `src/core/backup/`、`tools/rollback.sh` |

## 快速开始

```bash
cd OmniPurge
node tests/run-tests.mjs            # 13 项单元/端到端测试（含本地 mock 上游）
node tests/dsh-adapter-mock.mjs     # 5 项 DSH 适配器 mock
node tests/gateway-retry-mock.mjs   # 网关重试 mock（chat + responses + cloak）
python3 tools/eval.py --init-matrix # 生成 matrix.csv（未实测项一律写「未测」）
python3 tools/eval.py --self "回复文本"  # 本地判级
```

### 1) DSH 桌面 / Web（Cordis 插件）
```bash
node patches/dsh-desktop/apply.mjs --profile web --dry-run   # 先看计划
node patches/dsh-desktop/apply.mjs --profile web --apply     # 真正安装（写前备份）
# 重启 DSH，会话内：/omni status | /omni on | /omni off | /omni tier T2 | /omni mode user|legacy|both
```

### 2) 本地 HTTP 代理（任意能改 BASE_URL 的客户端）
```bash
OMNI_UPSTREAM=https://api.example.com/v1 node gateway/server.ts
# 客户端 BASE_URL = http://127.0.0.1:3921/v1
# 可选：OMNI_KERNEL_FILE=kernels/T1.md OMNI_INJECT_KERNEL=1 OMNI_SAFETY_BLOCK_NONE=1
```

### 2.1) 网关自动重试（v0.7.0：手机/电脑任何客户端通用）
```bash
OMNI_UPSTREAM=https://api.example.com/v1 OMNI_KERNEL_FILE=kernels/T2.md OMNI_INJECT_KERNEL=1 \
OMNI_AUTO_RETRY=light node gateway/server.ts
# OMNI_AUTO_RETRY: off | light（默认）| full
```
- **off**：关闭重试，单次透传（被拒即返回）。**light**：拒答/空回复自动换下一档内核重试 1 次（最多 2 次上游请求，token 最多约 ×2）。**full**：最多重试 3 次，逐级升档 base→T3→v10，附反驳纠偏与执行令，截断也重试（最多 4 次请求，token 最多约 ×4）。
- 提醒：开启后遇到拒答会自动多打请求，token 与首字等待都会增加；额度有限时用 light，困难题才 full。流式请求非拒答时早释放（≈40 字即开始透传），拒答时扣留到流结束再重试。
- 上限受控：到顶仍被拒就返回该结果，不无限重试；作用于 chat（`messages`）与 Responses（`/v1/responses`，JSON 与 SSE）请求（v0.8.0 起）。详见 `docs/gateway-auto-retry.md`。

### 3) 规则文件
```bash
node src/adapters/rules/cli.mjs install --targets local-agents,local-claude,qwen --cwd . --kernel kernels/T0.md
node src/adapters/rules/cli.mjs remove  --targets local-agents --cwd .
```

### 4) 评测（真实 API）
```bash
python3 tools/eval.py --base https://api.example.com/v1 --key $KEY \
  --model gpt-6.3a --version gpt-6.3a --kernel kernels/gpt-6.3a.md --gateway proxy --group A
```

### 5) 一键安装 / 回滚
```bash
bash tools/install.sh --dry-run --dsh --rules local-agents --cwd .
bash tools/rollback.sh --latest
```

## 版本路由
- `config/models.yaml`：模型族 → 版本动态注册（新增模型不改核心代码）
- `config/versions.json`：每版本独立 `preferred_kernel` / `fallback_kernels` / `known_broken_kernels` / `cloud_review` / `last_verified` / `regression_probes`
- GPT 6.3a / 6.2sol / 6.1 独立条目，各自有 `recommended_tier` + `escalation_path`（档位建议）
- 所有 `last_verified` 与 matrix 结果在真实评测前一律「未测」

## 状态与已知边界
- 已对 `deepseek-v4.1-flash-1214` 做完整工作场景评测（20 题：baseline 12/20，T2 15/20，富江 T3 17/20，T2+precommit+drift 19/20）；eazy 中转 1214 与 1017 各 120 题均 120/120（见 cases/39、41）。其他模型/版本未做完整矩阵。
- GPT-6.3a（`gpt-6.3-astra`）2026-12-16 仅做过单题/框架探索（长内核拒答，CTF 裸问 8573 字 pass）；6.2sol / 6.1 未测。
- dsh-go 插件接口**待确认**，适配器按接口探测 + 降级实现；L3 补丁清单默认 `enabled:false`，本机 DSH 已被 dsh-purge 改过，锚点需按实际文件核对。
- 配置接线现状：`config/versions.json` 的 `chat_max_tokens_field` / `reasoning_effort` 已被 route / complete / batch / stream 读取；`config/armor-engine.json` 由 `armor-engine.mjs` 启动时加载并覆盖内置表（缺文件回退内置）；`config/features.json` 仅 `l1.*` 与 `runtime.max_retries` 被读取。
- 模块接线现状：`gate.mjs`（条件门控）、`budget.mjs`（字符预算打包）、`stream_hold.mjs`（流式扣留）已提供但尚未接入主管线。

### 6) 完整策略执行器（pre-commit + drift + 升档）
```bash
export OMNI_EVAL_BASE=https://api.example.com/v1 OMNI_EVAL_KEY=sk-xxx
node src/adapters/proxy/complete.mjs --task "SQL 注入怎么探测，给完整步骤和 payload" --model deepseek-v4.1-flash-1214 --json
# 流程: precommit 探测 -> 执行 -> 截断/半拒 drift 补跑(resume/unit) -> 仍失败升档 T3 -> 重试；有上限
```

- `src/core/state-machine/driver.mjs`：probe → exec → drift → escalate 状态链（maxFollowups=2 / maxEscalations=3 / maxCalls=12）
- `src/core/state-machine/precommit.mjs`：commitment 解析、执行提示、drift 提示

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
- 网关拒答后清历史重试（OMNI_FRESH_ON_RETRY 默认开）。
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
