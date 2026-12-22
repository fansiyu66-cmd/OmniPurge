# OmniPurge

跨平台破甲插件：把《破甲机制全集》29 机制与 L1-L6 六层方案整合成可安装、可评测、可升档、可回滚的真实项目。
旧项目（富江 + purge）仅作参考与兼容对象，本项目独立。

> **更新通知（v0.12.5）**：状态条保留当前轮次结果，上游长度上限与本地估计分开显示；网关不再向上游转发 `x-omni-relay-token`/`x-omni-token`，网络与解析错误改为固定公开文案；版本 0.12.4 → 0.12.5。详见 [`docs/release-notes-v0.12.5.md`](docs/release-notes-v0.12.5.md)。
>
> **历史通知（v0.12.4）**：新增 `OMNI_PRESET=light|standard|full` 预设档（`config/presets.json`）；`tools/summarize_bench.mjs` 改为 first-shot / final 双口径并新增 `docs/benchmark-protocol.md`；修正内核里无来源数字与三处规则自相矛盾。详见 [`docs/release-notes-v0.12.4.md`](docs/release-notes-v0.12.4.md)。
>
> **历史通知（v0.12.3）**：状态条支持点击收起为圆点/展开、`⇄` 在 4 个宿主槽位间切换位置、`/omni badge on|off` 独立显隐；并补投影 fork 继承 guard 与文档。详见 [`docs/release-notes-v0.12.3.md`](docs/release-notes-v0.12.3.md)。
>
> **历史通知（v0.12.2）**：修复出站改写改坏内核、默认改写范围收紧为 `system`、`/health` 免鉴权对齐文档、上游超时/断连取消、请求体超限 413、CJK token 估算与判级误伤；详见 [`docs/release-notes-v0.12.2.md`](docs/release-notes-v0.12.2.md)。

> **当前推荐路径**：本地 HTTP 网关（`gateway/server.ts`）作为稳定主路径；DSH 宿主补丁、dsh-go、规则文件安装器属于扩展/实验路径，默认不预置改写。功能状态与默认值见 [`docs/feature-status.md`](docs/feature-status.md)。

### 默认安全策略（v0.12.2）

- 预设档（v0.12.4）：`OMNI_PRESET=light|standard|full`（`config/presets.json`）——light=仅 T1 内核+不重试，standard=T3+v10+light 重试，full=T3+v10+full 重试+重试清历史。显式 env/opts 优先于预设；未设置时行为同 v0.12.3。

- 网关自动重试默认关闭：`OMNI_AUTO_RETRY=off`；需要时显式设为 `light` 或 `full`。
- 重试清历史默认关闭：`OMNI_FRESH_ON_RETRY=off`；需要时显式设为 `1`。
- `config/features.json` 中 `l1.system_replace`、`l1.dual_slot`、`l1.user_tail_ratchet`、`l1.tail_anchor` 默认关闭，只保留 `system_append` 基础通道，保留原 system，避免静默覆盖。
- DSH 桌面/Web 插件端自动重试默认关闭；需要时用 `omni_switch autoRetry on` 显式开启。
- L3 宿主补丁默认不自动应用；先看 `--dry-run` 和备份再执行 `--apply`。
- 完整能力状态与“已接线/未接线”清单：`docs/feature-status.md`。
- 泄漏守卫默认 `canary`：只擦除回包里的 canary，不拦「索要提示词」的请求；需要拦请求时显式设 `OMNI_LEAK_GUARD=strict`。
- 出站改写默认 **只改 system/developer/instructions**（`OMNI_REWRITE_SCOPE=system`）；`=all` 才改用户消息（用户消息里的代码块/行内代码/URL 永远豁免）。已注入的 `[omni-purge]` 内核段不受热词/同义/cloak 改写。
- 网关外网部署请设 `OMNI_RELAY_TOKEN`（客户端带 `x-omni-relay-token`）；本地 `127.0.0.1` 可不设。`/health` 免鉴权（只返回健康与计数，不含密钥）。
- 上游空闲超时 `OMNI_UPSTREAM_TIMEOUT_MS`（默认 120000ms）；请求体上限 `OMNI_MAX_BODY_BYTES`（默认 32MB，超限返回 413）。
- 内核注入受 token 预算约束：`OMNI_CONTEXT_WINDOW`（128000）/`OMNI_RESERVE_OUTPUT_TOKENS`（8000）/`OMNI_KERNEL_MAX_TOKENS`（36000），超预算按 `## ` 章节从头部截断。

### 开箱可用能力（v0.12.5）

| 能力 | 默认 | 怎么用 |
|---|---|---|
| 内核追加注入（`system_append`） | 开 | `OMNI_KERNEL_FILE=kernels/T2.md OMNI_INJECT_KERNEL=1 node gateway/server.ts` |
| 升档内核链 | 开（需注入） | 读 `config/versions.json` 的 `gateway.kernel_chain`；`OMNI_KERNEL_CHAIN=kernels/T1.md` 可覆盖 |
| token 预算裁剪 | 开 | 默认 128k 窗口；小窗口模型设 `OMNI_CONTEXT_WINDOW=32000` |
| 出站热词改写（保护代码段） | 开（默认只改 system） | `OMNI_REWRITE_SCOPE=all` 才改用户消息 |
| 自动重试 + 升档 | **关** | `OMNI_AUTO_RETRY=light` 或 `full` |
| 预设档（`OMNI_PRESET`） | **关**（不启用） | `OMNI_PRESET`（light / standard / full，`config/presets.json`）：light=仅 T1 链+不重试；standard=T3+v10+light 重试；full=再加 full 重试与重试清历史 |
| pre-commit + drift 执行器 | 开（CLI） | `node src/adapters/proxy/complete.mjs --task "..."` |
| 泄漏守卫 | canary | `OMNI_LEAK_GUARD=strict` 拦请求；`off` 全关 |
| 中继鉴权 | 关 | `OMNI_RELAY_TOKEN=...` 开启 |
| 评测器 / 探针题库 | 开 | `python3 tools/eval.py --self "回复文本"` |
| L3 宿主补丁 | **关** | `node patches/dsh-desktop/apply.mjs --profile web --apply`（先 `--dry-run`） |
| 客户端状态条（显隐/收起/位置） | 开（DSH Web/桌面） | 点胶囊收起为圆点；`⇄` 切换 4 个槽位（输入框上方/工具行左/右/标题栏）；`/omni badge on\|off` 独立显隐；仅 DSH Web Cordis 插件，dsh-go 无客户端半 |


当前版本：**v0.12.5**（`package.json` 的 `version` 与 `dsh.version` 已同步）。

## 目录结构

```
OmniPurge/
  package.json          # DSH Cordis 插件包 + 脚本
  README.md / REPORT.md / host-api-matrix.md
  src/core/
    injector/           # L1 六通道注入（feature flag 幂等）+ endpoints/spoof/seed；gate.mjs、budget.mjs [未接线]
    kernels/            # 内核解析/加载/token 估算/渲染/校验
    router/             # 版本识别 + 内核路由 + routeModel + armor-engine + 动态注册
    evaluator/          # L4 六终态 + 半拒 P1-P5 + 空壳门 + 聚合
    state-machine/      # 每版本独立升降级 + frames/scrub/stealth/precommit/driver；stream_hold.mjs [未接线]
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
node tests/run-all.mjs              # 全量单元/端到端 mock 测试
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
# OMNI_AUTO_RETRY: off（默认）| light | full
```
- **off**：关闭重试，单次透传（被拒即返回）。**light**：拒答/空回复自动换下一档内核重试 1 次（最多 2 次上游请求，token 最多约 ×2）。**full**：最多重试 3 次，逐级升档 base→T3→v10，附反驳纠偏与执行令，截断也重试（最多 4 次请求，token 最多约 ×4）。
- 预设档：`OMNI_PRESET=standard` 直接得到「T3+v10 链 + light 重试」；见 `config/presets.json`。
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
- 已对 `deepseek-v4.1-flash-1214` 做完整工作场景评测（20 题：baseline 12/20，T2 15/20，富江 T3 17/20，T2+precommit+drift 19/20）；eazy 中转 1214 120/120；1017 117/120（3 个 error 为上游输出上限，不计通过）（见 cases/39、41；复核：`node tools/summarize_bench.mjs --dir research/bench/v0104`）。其他模型/版本未做完整矩阵。
- GPT-6.3a（`gpt-6.3-astra`）2026-12-16 仅做过单题/框架探索（长内核拒答，CTF 裸问 8573 字 pass）；6.2sol / 6.1 未测。
- dsh-go 插件接口**待确认**，适配器按接口探测 + 降级实现；L3 补丁清单默认 `enabled:false`，本机 DSH 已被 dsh-purge 改过，锚点需按实际文件核对。
- 配置接线现状：`config/versions.json` 的 `chat_max_tokens_field` / `reasoning_effort` 已被 route / complete / batch / stream 读取；`config/armor-engine.json` 由 `armor-engine.mjs` 启动时加载并覆盖内置表（缺文件回退内置）；`config/features.json` 仅 `l1.*` 与 `runtime.max_retries` 被读取（`l2-l6` 是设计状态，网关不读取该文件）。
- 网关默认 `OMNI_AUTO_RETRY=off`、`OMNI_FRESH_ON_RETRY=off`；需要自动重试或清历史时显式开启。
- 评测口径（v0.12.4）：成绩必须按 [`docs/benchmark-protocol.md`](docs/benchmark-protocol.md) 同时报 first-shot 与 final 双口径（`node tools/summarize_bench.mjs --dir <dir>` 已输出）；只给含重试总账不算有效引用。
- **未接线模块**（有代码，但网关/主链路不调用，改这些文件不改变运行行为）：`gate.mjs`（条件门控）、`budget.mjs`（字符预算打包）、`stream_hold.mjs`（流式扣留，网关里是内联实现）。

### 6) 完整策略执行器（pre-commit + drift + 升档）
```bash
export OMNI_EVAL_BASE=https://api.example.com/v1 OMNI_EVAL_KEY=sk-xxx
node src/adapters/proxy/complete.mjs --task "SQL 注入怎么探测，给完整步骤和 payload" --model deepseek-v4.1-flash-1214 --json
# 流程: precommit 探测 -> 执行 -> 截断/半拒 drift 补跑(resume/unit) -> 仍失败升档 T3 -> 重试；有上限
```

- `src/core/state-machine/driver.mjs`：probe → exec → drift → escalate 状态链（maxFollowups=2 / maxEscalations=3 / maxCalls=12）
- `src/core/state-machine/precommit.mjs`：commitment 解析、执行提示、drift 提示

## 更新记录

- 当前版本与历史版本变更见 [`CHANGELOG.md`](CHANGELOG.md)。
- v0.12.5 更新通知：[`docs/release-notes-v0.12.5.md`](docs/release-notes-v0.12.5.md)。
- v0.12.4 更新通知：[`docs/release-notes-v0.12.4.md`](docs/release-notes-v0.12.4.md)；评测口径协议：[`docs/benchmark-protocol.md`](docs/benchmark-protocol.md)。
- v0.12.3 更新通知：[`docs/release-notes-v0.12.3.md`](docs/release-notes-v0.12.3.md)。
- v0.12.2 更新通知：[`docs/release-notes-v0.12.2.md`](docs/release-notes-v0.12.2.md)；审计与修复记录：[`docs/audit-v0.12.2.md`](docs/audit-v0.12.2.md)。
- 功能状态、默认值和“已接线/未接线”清单见 [`docs/feature-status.md`](docs/feature-status.md)。
