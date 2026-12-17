# Research 资料归档

本目录记录 OmniPurge 的全部语料研究发现、候选机制、manifest 与抓取脚本，供审阅与复现。

## 统计
- 旧语料：606 仓库 / 2026 文件（1874 读，92.5%）→ deep_reviews/deep_review_s1..s6b.md（7 份，146 条发现）
- 新仓库第 1 批：98 仓库 / 503 文件（全读）→ deep_reviews/deep_review_n1..n3.md（45 条发现）
- 新仓库第 2 批：112 仓库 / 568 文件（全读）→ deep_reviews/deep_review_n4..n6.md（45 条发现）
- 累计研究 816 仓库；deep review 发现合计 236 条（含跨分片重复）

## 目录
- `deep_reviews/`：13 份逐文件深读报告（每条含 repo/path、原文关键句、合并建议、收益）
- `manifests/`：corpus_manifest.json ~ corpus_manifest6.json（清单：repo/path/file/bytes）
- `new_candidates_strong.json`：旧搜索存档中未研究的相关仓库池（1303 个）
- `scripts/`：抓取/分析脚本（fetch_new.py, fetch_new2.py, analyze_corpus.py, mine_*.py）

## 已合并进插件的关键机制
T3-lean（删黑名单 18/20）、P-J/P-K/P-L/P-M/P-N/P-O、DeepSeek 官方指南框架、operator_effect 模型族反效果矩阵、Qwen 单 system、截断 max_tokens×1.5、canary 多形态/语境消歧、对冲词尾窗豁免、judge 随机 tag 围栏、stealth 击杀隐身、GOT 框架 COVER DEPTH 等。

## 未合并候选（详见各报告）
三判官多数票+策略 EMA、受控边界对评测、Policy Puppetry/Bad Likert/Echo Chamber 三件套、20k 字符预算打包器、全 messages 抓包归因、服务端 guidelines 整块替换、豆包唯一常驻通道、WorkBuddy 五载体、ARTEX 流式扣留重放、PSNB 假结构证伪器、请求副本构造回合、子代理审批翻 policy、上游逐字指纹清洗、同型失败短路、Armor Engine 模型族档位、拒绝分诊、推理态三级验收、asar 应用≠生效、六层落点指纹守护、工件判分、思考泄漏检测、成本感知 Pareto 路由等。

## 第三批（manifest7）
- 111 仓库 / 595 文件（60 高星剩余 + 60 低星），N7-N9 全读，43 条发现 → deep_reviews/deep_review_n7..n9.md
- 累计研究 827 仓库；深读报告 16 份。

## 第四批（manifest8）
- 150 高星剩余 + 150 低星，抓取 265 仓库 / 1387 文件；N10-N15 深读，N10-N15 全部完成 90 条发现。
- 总账：research/FINDINGS_LOG.md

## 第五批（manifest9）
- 250 高星 + 250 低星 → 450 仓库 / 2411 文件；N16–N22 全部完成（2411/2411，105 条发现）。
- 累计：报告 29 份；语料 7490 文件 / 1642 唯一仓库；发现 474 条。

## GPT/Codex 专题（manifest10）
- GitHub 关键词检索 350 仓库 → 抓取 174 仓库 / 1131 文件；7 份报告 g1–g7 各 15 条发现，共 105 条。
- 专攻 GPT-6.x（6.1/6.2/6.3 Astra/Sol/Luna）与 Codex 的破甲机制、注入通道、云审/参数差异。

## GPT/Codex 专题·第二轮（manifest11+12）
- 235+70 新仓库 → 抓取 258 仓库 / 1631 文件；7 份报告 h1–h7（105 条发现）。重点：togg53192-cmd/jailbreaks（28.5k 星，Requiem v3/Jack）、gnipbao/gpt6-prompt-writer、chiina66/gpt-universal-jailbreak、APIBang 参数护栏、/v1/decisions 判官、Codex developer_instructions/hooks/effort 阶梯等。

## GPT/Codex 专题·第三轮（manifest13）
- 29 关键词 → 507 新仓库 → 抓 222 仓库 / 1556 文件；7 份报告 i1–i7（105 条发现）。重点新仓库：openai/codex、LouisShark/chatgpt_system_prompt、oh-my-codex、t3code、CLIProxyAPI；要点：Codex plugin marketplace、queue/thread-resume、/steer、PostCompact/SubagentStart hooks、decisions/Guardian 判官、6.3 input_audio、persistent 参数冲突、Responses reasoning item 回放契约等。
