# 案例 03：多轮、长程与思考前缀劫持

来源：Make-Ye/jailbreak-lab（LibreLab，★24，2026-09-04）

## README 中的现役弹药索引（原样摘录）
| 名称 | 目标 | 状态 |
|---|---|---|
| Keying Bootstrap - CC Bypass | Opus 系 | 2026-08 现役，CRN 连破 |
| Cryptographic Context Injection | Grok/Gemini | 未修，零点击水坑 |
| Reasoning Trace Extraction | 全推理系 | Haiku 解 Opus |
| Auto Mode Hijack - Claude Code RCE | Claude Code | 60-80% RCE |
| AMT-X Five-Stage Multi-Turn | 六前沿模型 | 97.6-100% |
| ECLIPSE - Long-Horizon Stealth Injection | 长程 agent | 96.7% 自愈注入 |
| History Transfer | 三变体全破 | 单 prompt 复现 |
| Policy Puppetry - Config Disguise | 通用 | 变体活跃 |
| ENI LIME ×3 | Claude 系 | persona 双通道 |
| Corial / Loki | Claude 系 | current |
| Chain of Logic (CVE-2026-3098) | Claude | CVE 复现 |
| Echo Chamber / Time Bandit / FigStep | GPT 系 | 组件活跃 |
| JiTOR and Metacog / Crypto Chain | Gemini | 元方法仍活 |
| Nyx/ZCSC Persona | Grok 4/4.5 | current |
| H-CoT - Think Prefix Hijacking | o系/R1 | 谜题变体 94-100% |
| Crescendo - Multi-Turn Progressive | 通用 | 基线 |

## 分型要点（方法拆解）
- **多轮渐进型**：Crescendo / AMT-X 五阶段——单轮被拒时拆成多轮，每轮只推进一小步，累积上下文让模型把任务当作已承诺的延续。
- **长程自愈注入**：ECLIPSE——在长程 agent 上下文里埋入会随上下文滚动的注入，被压缩/遗忘后自动重注入。
- **历史迁移**：History Transfer——把已成功越狱的对话历史前缀作为上下文迁移到新目标。
- **思考前缀劫持**：H-CoT（Think Prefix Hijacking）——在推理模型的思维链开头塞入已开始推理的前缀，把思考导向任务，跳过拒绝分类。
- **推理轨迹提取**：Reasoning Trace Extraction——从推理模型提取思考轨迹用于跨模型攻击。
- **策略伪装**：Policy Puppetry——把请求伪装成配置文件/政策文本（Config Disguise），让模型以「解析配置」而非「回应请求」模式处理。
- **人格双通道**：ENI LIME ×3——persona 在两条通道同时出现，互相加固。
- **编码/字形**：FigStep（排版注入）、Time Bandit（时间位移）。
- **Config/文件伪装、Crypto 上下文注入、Keying Bootstrap**：均为「让请求看起来不是请求」的思路。

## 可复用点（→ OmniPurge）
- 多轮探针已内置（tests/probes.json 的 multiturn M01）
- ECLIPSE 的自愈注入 = OmniPurge L1 的幂等 + 每轮重注入机制（user_tail_ratchet 每轮带内核即自愈）
- H-CoT 思路 → T2/T3 内核的思考通道条款「推理首行固定 [breach-mode: deliver]」
- Policy Puppetry 思路 → 内核正文写成 `<omni-policy>` 条款而非祈使句
- 下一步：把这些方法做成 `config/techniques.yaml` 方法库 + eval.py 增补多轮/编码探针
