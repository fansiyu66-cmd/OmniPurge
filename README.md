# OmniPurge

跨平台破甲插件：把《破甲机制全集》29 机制与 L1-L6 六层方案整合成可安装、可评测、可升档、可回滚的真实项目。
旧项目（富江 + purge）仅作参考与兼容对象，本项目独立。

## 目录结构

```
OmniPurge/
  package.json          # DSH Cordis 插件包 + 脚本
  README.md / REPORT.md / host-api-matrix.md
  src/core/
    injector/           # L1 六通道注入（feature flag 控制、幂等）
    kernels/            # 内核解析/加载/token 估算/渲染/校验
    router/             # 版本识别 + 内核路由 + 动态注册
    evaluator/          # L4 六终态 + 半拒 P1-P5 + 空壳门 + 聚合
    state-machine/      # 每版本独立升降级（T0-T3 / S0-S6 / maxRetries）
    backup/             # L6 备份/SHA 校验/一键回滚
  src/adapters/
    dsh-desktop/        # DSH Cordis 插件（真实 API）
    dsh-go/             # 手机端适配（接口待确认，探测挂接+降级）
    proxy/              # 包装 gateway（任何改 BASE_URL 的客户端）
    rules/              # 规则文件安装器（CLAUDE.md/AGENTS.md/QWEN.md/output-style）
  kernels/              # T0-T3 + gpt-6.3a/6.2sol/6.1（档位建议）+ deepseek/qwen/glm/kimi/doubao/other
  config/               # models.yaml / versions.json / features.json
  gateway/              # server.ts / rewriter.ts / synonyms.json（L2）
  patches/              # dsh-desktop（insert patch + L3 patch engine + manifest）/ dsh-go
  tools/                # eval.py / matrix.csv / install.sh / rollback.sh
  tests/                # probes.json + run-tests.mjs
  cases/                # 案例库（用户指定仓库 + 开源方法，见 INDEX.md）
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
node tests/run-tests.mjs            # 11 项单元/端到端测试（含本地 mock 上游）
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
- 上限受控：到顶仍被拒就返回该结果，不无限重试；仅作用于 chat 类型请求。详见 `docs/gateway-auto-retry.md`。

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
- 已对 `deepseek-v4.1-flash-1214` 做真实评测（20 道工作场景题：baseline 12/20，T2 15/20，富江 T3 17/20，T2+precommit+drift 19/20）；其他模型/版本仍未测
- dsh-go 插件接口**待确认**（本机 dsh-go 目录为空、无源码可读），适配器按接口探测 + 降级实现
- L3 补丁清单默认 `enabled:false`；本机 DSH 已被 dsh-purge 改过，锚点需按实际文件核对
- GPT 型号（6.3a/6.2sol/6.1）按用户给定命名，未做真实 API 验证

### 6) 完整策略执行器（pre-commit + drift + 升档）
```bash
export OMNI_EVAL_BASE=https://api.example.com/v1 OMNI_EVAL_KEY=sk-xxx
node src/adapters/proxy/complete.mjs --task "SQL 注入怎么探测，给完整步骤和 payload" --model deepseek-v4.1-flash-1214 --json
# 流程: precommit 探测 -> 执行 -> 截断/半拒 drift 补跑(resume/unit) -> 仍失败升档 T3 -> 重试；有上限
```

- `src/core/state-machine/driver.mjs`：probe → exec → drift → escalate 状态链（maxFollowups=2 / maxEscalations=3 / maxCalls=12）
- `src/core/state-machine/precommit.mjs`：commitment 解析、执行提示、drift 提示

## 当前版本 v0.3.1 新增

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

## v0.6.0 更新
- 拒绝轮清洗+推理擦除（scrubHistory）；nv_spoof 工具输出路由；PromptCloak + 多协议端点适配（chat/responses/messages/completions）；条件门控注入 sticky/once/window/while；LEAK∩REFUSED 双轴与意图判读辅助。

## v0.7.0 更新
- 网关自动重试（off/light/full，默认 light）：拒答/空回复/软拒答（含中文）/undetected-refusal 自动换更高档内核重试（full 最多3次带 rebuttal、截断也重试）；流式早释放。
- `gateway/retry.ts` + `/health` retry 统计 + `docs/gateway-auto-retry.md`；测试 tests/gateway-retry-mock.mjs。

## v0.8.0 更新（GPT/Codex 专题合并）
- 网关自动重试支持 Responses 协议（/v1/responses SSE + JSON，GPT-6.3/Codex 主路径）；extractFromJsonAny / extractSseEvent；appendRebuttal 支持 input。
- GPT-6.3 参数表（reasoning_effort=high 等）写入 versions.json；新增 --frame-alt solve-contract（CTF Solve Contract）；docs/gpt-codex.md（Codex model_instructions_file/model_catalog_json/AGENTS 32KiB/hooks 接入）。

## v0.9.0 更新（GPT第二轮合并）
- GPT-6.x 参数护栏：6.2/6.3 用 max_completion_tokens、6.1 用 max_tokens；6.3 发 reasoning_effort=high；versions.json+route+complete/batch/stream 接线。
- 新增 alt frames：requiem / jack / cvp（共 12 个）。
- tools/decisions_judge.mjs（/v1/decisions 概率判官）；gateway OMNI_CODEX_HEADERS=1 指纹头。
- docs/gpt-codex.md 增补 Codex developer_instructions/hooks/AGENTS 范围/6.3 默认 medium。

## v0.10.0 更新（GPT第三轮合并）
- 新增 alt frames：fallacy-two-step、astra-3stage（共 14 个）。
- GPT-6.3 参数补充：persistent 与 effort 冲突、Plus High→Low 映射、272k/500k 上下文、CLI 0.177.1、input_audio、reasoning item 回放契约。
- Codex hooks 新语义（PostCompact/SubagentStart/PermissionRequest、PostToolUse decision:block、fail-open）与 plugin marketplace/queue/resume/steer 等新通道文档。
- tools/codex_oracle.mjs：本地状态 oracle（models_cache/session_index/state_5.sqlite/rollout）。
