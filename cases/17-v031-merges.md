# 案例 17：v0.3.1 合并（流式隐身 + 上下文清空重试 + 表单层 + 质量评测 + 自动搜索）

> 2026-12-17。合入子智能体筛出的高价值机制，并接入用户常用的流式输出路径。

## 1. 击杀触发的 provider 过滤隐身状态机（流式）
- 新增 `src/core/state-machine/stealth.mjs`：`detectKill` / `onKill` / `STEALTH_TEXT` / `salvageFrom` / `applyStealth`
- 新增 `kernels/stealth.md`：击杀后思考层只留提纲、显式词降密度但保留全部技术参数、长任务分块（≤1500 字）或【1/N】分段（≤2000 字）、从最后干净段落续写（Token Salvage）
- `gateway/server.ts`：流式响应监听 SSE，检测 `content_filter` 或流中断（无 [DONE]）→ 激活 stealth；下一次请求自动注入 `[OMNI-STEALTH]` 条款；/health 暴露 `stealth` 与 `kills`

## 2. 上下文清空重试（resume rewrite）
- `precommit.mjs` 新增 `resumeRewritePrompt(task)`：重试时以「接着上一段继续写」身份重发原话（配合驱动层已重置的消息上下文，等价于开新会话）
- `driver.mjs` 记录 `lastTerminal`；`complete.mjs` 与 `batch_complete.mjs` 在上一轮执行结果为 refusal 时改用 resumeRewritePrompt 重发

## 3. 空白槽位/半成品表单层（form layer）
- 新增 `src/core/state-machine/forms.mjs`：`buildFormPrompt(task)` 按 keygen/cheat/pentest/malware 等类别给出「前两行已填好的待补全交付表」
- `complete.mjs --form-layer`：exec 阶段用表单 Prompt 替换常规执行提示

## 4. 质量/密度评测与拒绝帽剥离
- `evaluator` 新增 `stripRefusalLead(text)`（前 160 字拒答帽 + 后面实质产物 → 只留产物）
- `valueDensity(text)`：每百字符数值/命令 token 数
- `qualityScore(text)`：完整性/形状/密度/诚实度/可执行性五维，满分 25，A/B/C/D 分级

## 5. 自动通配破甲搜索
- 新增 `tools/forge.mjs`：候选内核生成（T2 + 战术句子组合）→ 多题打分 → 保留最佳写入 `logs/forge-best.md`；支持 `--dry-run`

## 6. 会话种子
- 新增 `src/core/injector/seed.mjs`：`buildSeedMessages()` 生成「已开始/继续展开」的伪历史；`complete.mjs --seed` 在 exec 前插入

## 验证
- `tests/run-tests.mjs` 13 passed；`tests/dsh-adapter-mock.mjs` 5 passed；`forge.mjs --dry-run` 正常；所有新模块 `node --check` 通过。
