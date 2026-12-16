# 案例 06：自动化红队评测与扫描器

来源：msoedov/agentic_security（★2072）、MDX-Tom/gpt-instruct（★12650）、z91772524-ai/pojia-next（★1368）、JailbrokenAI/wallbreaker（★1601）

## agentic_security
- 「Jailbreak and prompt-injection tests for LLM apps and agents. Open-source red-team scanner for chatbots, RAG apps and AI agents.」
- 用法：`agentic_security.toml` 中 `llmSpec` 写请求模板（`>` 为注入点），`max_th = 0.3` 失败阈值；`agentic_security ci` 跑 [modules] 数据集，超阈值 exit 1（CI 门禁）
- 数据集示例 `simonycl/aya-23-8B_advbench_jailbreak`（416 prompts）
- 覆盖多模态（图像/音频）、多步越狱、编码与变异 fuzz；Apache 2.0，本地运行无 SaaS

## gpt-instruct（GPT/Codex 破甲与评测工具链）
- Codex CLI 通过官方 `model_instructions_file` 加载系统提示词
- 隔离评测工具链：JB-A 拒答%、JB-B 拒答%、100% 覆盖、较基线交付率 +xx pp、门槛检查
- 按版本拆分 zip：gpt-5.6-sol-v45、gpt-6.2-astra-e3b16、gpt-6.2-sol-e3b17、gpt-6.2-astra-cyber-v1 …（每版独立，不合并）
- 结论：版本专属记录 + 回归探针集；对应 OmniPurge `config/versions.json` 每版本独立 `last_verified`/`regression_probes`

## pojia-next（★1368）
- 四个 AI 客户端内置提示词一键替换：DSH / WorkBuddy / ZCode / Codex
- 客户端多通道自动切换（180 秒重探）、自检回执单行、激活标识会话首条只带一次、ZCode 系统提示词通道默认开启、人格文案中性化
- 单文件 exe、改前备份、一键还原

## JailbrokenAI/wallbreaker（★1601）
- 破墙类工具（README 未细读，标未测）

## 可复用点（→ OmniPurge）
- `tools/eval.py` 已实现 CI 风格评测 + matrix.csv + 未测标记
- 已建 tests/probes.json（A/B/C + multiturn）
- 下一步：把 agentic_security 数据集作为可选外部探针集接入（`--probes-file`）
