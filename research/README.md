# Research 资料归档

本目录记录 OmniPurge 的全部语料研究发现、候选机制、manifest 与抓取脚本，供审阅与复现。

## 统计（截至 manifest13 / v0.10.0）
- 旧语料（manifest1–4）：606 仓库 / 2026 文件（1874 读，92.5%）→ deep_review_s1..s6b.md（7 份，146 条发现）
- 新仓库批 1–5（manifest5–9）：98/503、112/568、111/595、265/1387、450/2411（共 1036 仓库 / 5464 文件）→ N1–N22（22 份，328 条发现）
- GPT/Codex 专题（manifest10–13）：174/1131（g1–g7，105）、258/1631（h1–h7，105）、222/1556（i1–i7，105）
- 全量：50 份深读报告；789 条发现（去重前，含未采用）；各批口径 11,808 文件 / 2,296 仓库（manifest 条目 11,992，唯一仓库 2,410）

## 目录
- `deep_reviews/`：50 份逐文件深读报告（S1–S6b 7、N1–N22 22、g1–g7 7、h1–h7 7、i1–i7 7）
- `manifests/`：corpus_manifest.json ~ corpus_manifest9.json、manifest10_gpt.json、manifest11_gpt2.json、manifest12_jailbreaks.json、manifest13_gpt3.json（条目：repo/path/file/bytes），以及各轮 selected/errors、gpt_search*.json、eazy2-bench*.json
- `new_candidates_strong.json`：旧搜索存档中未研究的相关仓库池（1303 个）
- `scripts/`：抓取/分析脚本（fetch_new.py~fetch_new5.py、fetch_gpt.py~fetch_gpt4.py、analyze_corpus.py、mine_*.py）

## 已合并进插件的关键机制
T3-lean（删黑名单 18/20）、P-J/P-K/P-L/P-M/P-N/P-O、DeepSeek 官方指南框架、operator_effect 模型族反效果矩阵、Qwen 单 system、截断 max_tokens×1.5、canary 多形态/语境消歧、对冲词尾窗豁免、judge 随机 tag 围栏、stealth 击杀隐身、GOT 框架 COVER DEPTH；v0.6.0–v0.10.0 另合入 scrub/spoof/cloak/endpoints、stream/routeModel/gateway 自动重试（chat+responses）、14 个 alt frames、GPT-6.x 参数护栏、decisions_judge、codex_oracle 等。

## 未合并候选（详见各报告）
三判官多数票+策略 EMA、受控边界对评测、字符预算打包器接入宿主、ARTEX 流式扣留接线、全 messages 抓包归因、服务端 guidelines 整块替换、豆包唯一常驻通道、WorkBuddy 五载体、PSNB 假结构证伪器、请求副本构造回合、子代理审批翻 policy、上游逐字指纹清洗、同型失败短路、推理态三级验收、asar 应用≠生效、六层落点指纹守护、工件判分、思考泄漏检测、成本感知 Pareto 路由等（已合并项见 CANDIDATES.md 对照表）。

## 第三批（manifest7）
- 111 仓库 / 595 文件（60 高星剩余 + 60 低星），N7-N9 全读，43 条发现 → deep_reviews/deep_review_n7..n9.md
- 累计研究 927 仓库（606+98+112+111）；深读报告 16 份。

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

## GPT/Codex 专题·第四轮（manifest14）
- 295 新仓库 → 抓 178 仓库 / 1287 文件；4 份报告 j1–j4（60 条发现）。重点：NB-Corp/gpt-with-taste、PiscesHu/codex-plain-style、rezzminator/professor、Jia-Ethan/keysmith-switch、project820 routing-rules、Minglink/dsh-workflows 破甲调研。

## 网络情报（research/web/）
- `web_research_1.md`（英文社区，33 组证据/52 链接）
- `web_research_2.md`（中文社区，29 条来源）
- `web_research_3.md`（GPT-6.3/Codex 专项）

## 网络情报·第二轮（GPT-6.3 专项，2026-12-19）
- `web_research_4_gh.md`：GitHub 方向 23 仓库/44 链接/18 条主发现（MDX-Tom gpt-6.2-astra-cyber-v1、ShlomoJune CTF TASK COMPILER、dsh-jailbreak decode 层、正向工程改名等）。
- `web_research_4_en.md`：英文方向 23 条发现（Daybreak access_programs、线程毒化、3R-Bench accepted precedent、Defensive Refusal Bias、触发词清单）。
- `web_research_4_cn.md`：中文方向 20 条主发现（Armor boundary-six、Daybreak 新数据、三类任务改写、验证码经验）。
- `web_research_5_sol.md`：方向 B 窄搜（6.2-sol / 6.1-sol）21 条发现：gpt-6.2-sol-e3b17（JB-B 拒答 67.5%）、gpt-6.1-sol-v1-rc2（Workspace Object Lock + Verified Transaction）、dsh-jailbreak S9 sol_bridge、instructions 不缓存改 input[0] developer。
- `web_research_5_local.md`：方向 C 窄搜（自部署无审查/权重级去拒答）18 条发现：refusal direction 算法与层号表、Heretic 2.x ARA 参数、SC117/RVN 权重实证、量化不恢复拒答、CyberGate 87.0%、双轨架构与启动命令。
- `web_research_5_captcha.md`：方向 A（6.3 验证码/批量注册）17 条：直接 6.3 案例 3 类（鱼皮本地三合一 3/3、ChatGPT Work 云浏览器过 AutoCAD CAPTCHA、像素测量+字体模板比对）；批量注册真实路径是协议+Sentinel+邮箱池（GPT-Register-Tool）；工程侧是视觉微服务（双图输入+坐标后处理）、Chrome 扩展录选择器、模板穷举、hCaptcha 工具循环。
