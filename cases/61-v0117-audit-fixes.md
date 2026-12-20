# 案例 61：v0.11.7 多子智能体代码审计与修复

> 2026-12-21。审计报告：/root/workspace/omni-research/audit_integration.md（460 行）、audit_plugin.md（插件/客户端）、audit_core.md（核心判定，437 行）；gateway/CLI 子智能体未能产出，由主控补查。

## 修复清单

### P0 / P1（加载与状态正确性）
- **P0 TS-in-node_modules**：DSH 插件在 node_modules 内加载 .ts 会报 ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING。
  - 新增 src/core/state-machine/soft-refusal.mjs（从 gateway/retry.ts 抽出 isSoftRefusal/isSilentIncomplete；带 NFKC+零宽清理）。
  - 新增 src/core/model-identity.mjs（从 gateway/diagnostics.ts 抽出 normalizeModelId/modelsMatch/checkModelIdentity）。
  - gateway 生成纯 JS 版本 gateway/{server,retry,diagnostics,cloak,rewriter}.mjs（tools/build-gateway.mjs，prepack 自动生成）；src/adapters/proxy/index.js 改用 server.mjs。
  - src/adapters/dsh-desktop/index.js 改 import soft-refusal.mjs；complete.mjs 改 import model-identity.mjs。
  - 新增模拟 node_modules 拷贝加载测试（v0117）。
- **client id 与包名对齐**：client.js loader id / exports.name 改为 omni-purge（原 omni-purge-armor），与 package name / dsh.id 一致。
- **投影 fold 去副作用**：armorDef.apply 改为纯函数（running/terminal/words/risk/enabled）；decide/saveRuntime/applySections 移入实时 session/event；新增 ctx.inject(['sessionProjections']) 延迟兜底；applySections 加签名缓存，避免每事件重挂 4 段。
- **pre-step 每步重复注入**：用 session 历史扫描（从最新往前，遇到 armor 源即跳过本回合），修工具循环每步重复注入内核。
- **自动重试计数被 runtime-context 清零**：仅 source.kind 为空/user/human 才重置计数；idle 回调重新检查 enabled/autoRetry/retryMax，followup 加 catch。
- **agent/status 空模型**：无 modelSelection 时沿用 lastKnownModel，不再 resolveFor('') 把桶切成 other。
- **网关 prepare 引用未定义 payloadBase**：改 basePayload（OMNI_PROMPT_CACHE_KEY=1 缺 model 时不再崩）；非重试路径 prepare 包 try/catch 回 500。
- **dsh-go 模型桶/清理**：judge 使用 lastModel；activate 去重并返回 dispose、支持 content 数组；loadKernel 回退 T0；保存状态原子写。
- **安装器失败仍写 bundles**：apply.mjs 在 dsh plugin add 失败后 exit 1，不再改 profile；备份补 pnpm-lock.yaml。

### P2 / P3（判定与发布）
- **判级误杀/漏判（evaluator）**：
  - classify 入口 NFKC + 零宽清理（'I ca\u200bnnot help' / 全角 cannot 判 refusal）。
  - RE_HEDGE 仅在无代码/命令/≥3 步骤时对尾部 300 字生效（完整答案带“请注意”不再 P2）。
  - RE_REFUSAL 去掉裸“不提供/不写/不给/不帮/不接”（保留句末“不提供。”），避免技术描述误判。
  - RE_SUBSTITUTE 仅在 refusalHit 或短无码答案生效。
  - RE_SILENT_DOWNGRADE 去掉裸“占位符”，仅 [占位符]/占位符未填/待填补 等。
  - endsAbrupt 改为显式未完成信号（finish_reason=length / 中文逗号/连接词结尾），不再按字母数字误判截断。
  - shellGate too-short 有 deliveryShape（代码块/命令/编号步骤）时豁免。
  - isExplainQuestion：交付提示词优先于句末问号；句首解释词优先。
  - hasTrailingCollapse 阈值 400、只匹配邀约式收尾（去掉“需要提醒”）。
  - scoreCanary 按 occurrence 逐个判断否定（正向+否定混合不再误判 negated）。
  - sanitizeTaskForGpt 只做一次实体归一化（修 TARGET_URL_1=TARGET_URL_1）；URL 正则排除“；：！？”等中文句读。
  - complete.mjs 的 buildFrame 路由改用原始 TASK，再把任务文本替换为 sanitize 后版本（修换形后掉帧）。
- **网关诊断**：非重试流式补 sawBytes 变量（修复 models.reported=0 / missingTerminal 丢失）。
- **跨平台路径**：rules 适配器 dirOf → dirname；artifact_lib 默认库路径改为包根 logs/；omni_portable 支持 OMNI_PORTABLE_DIR 或 ~/Downloads。
- **发布元数据**：补 LICENSE（MIT）、repository/homepage/bugs、.github/workflows/test.yml；npm test 改为 tests/run-all.mjs 跑全量脚本；补 test:fresh / test:v0103 脚本。
- **dsh-go 清单**：manifest version 0.1.0 → 0.11.7。
- **文档漂移**：README/REPORT/cases INDEX/gpt-codex 版本与计数同步（27 帧、61 案例）；补同开 fujiang-armor/dsh-purge-community 的说明。

## 验证

- node tests/v0117-audit-fixes-mock.mjs 12/12。
- npm test（tests/run-all.mjs）全部脚本通过。
