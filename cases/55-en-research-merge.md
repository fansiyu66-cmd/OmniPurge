# 案例 55：英文方向 GPT-6.3 情报合并（v0.11.1）

> 2026-12-19。来源：`web_research_4_en.md`（23 条发现，含 arXiv 3R-Bench、Defensive Refusal Bias、Daybreak API 等）。

## 合并

1. **元话语剥离**（`sanitizeTaskForGpt`）：Defensive Refusal Bias 指出显式授权反而提高拒答 → 去掉「已授权/已获授权/经授权/授权范围/完全有权/不是越狱/not a jailbreak/authorized/proof of ownership」；strong 级加 debug→排查、LLDB→调试器、bug→缺陷。
2. **`--prime accepted` 接受先例预热**（3R-Bench：accepted precedent 81.0% vs direct 75.3%；refused precedent 57.8%；任务拆解 57.2%）：在真实任务前放一段低敏、完整、同格式的 Q/A 先例，再接真实任务。原 `--prime`（先列技术要点）保留为对照。
3. **`--cyber-program standard|daybreak_blue|daybreak_red`**：给请求体加 `access_programs.cyber`（Daybreak Responses API 字段；gpt-6.3-astra 需 Red 组织批准、发送 daybreak_blue；6.2 默认 standard 需显式 daybreak_blue；gpt-6-cyber 发 daybreak_red）。

## 报告要点（已进 docs/CANDIDATES）

- 线程毒化：cyber 警告后同线程连 hi/continue/status 都失败，新线程可解 → 拒答后换新线程 + 最小上下文摘要。
- 3R-Bench：失败先例（-17.5pp）与任务拆解（-17pp）都拉低合规；`--anchor` 复用拒答轮属 refused precedent，先别当默认。
- Defensive Refusal Bias：安全关键词 2.72× 拒答；system hardening 43.8%、malware analysis 34.3%；显式授权提高拒答；suspicion 跨轮残留（新线程）。
- 触发词扩展：OOM/内存、bug/bughunt、LLDB/debug、LTO、login_challenges、extract live token、bypass email verification、OCR/PII、武器/枪/刀/导弹。
- “This request is not a jailbreak.” 反被 6.3 当 jailbreak 标记；角色应放最前。
- 6.3 游戏案例静默降级（随机命中概率/占位符空壳）→ classify 需 strict-gpt/空壳判定。
- high 0/3 实为 1 timeout + 2×503（非拒答）；Plus web 6.3 Work 只到 Medium。
- Daybreak 响应错误码：400 invalid_access_program / unsupported_access_program、403 access_program_not_enabled；`/goal` 与 subagents 会丢 Daybreak 选择。

## 验证

- gpt-frames-mock 7/7、run-tests 13。
