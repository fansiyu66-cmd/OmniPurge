# Deep Review corpus_manifest8[0:232]

- 覆盖：读取文件数 232 / 分片总数 232，涉及仓库数 44（sha256 去重后 217 份唯一内容；9 组 24 份字节级重复）。

## 有用新发现

1. **Guard-flip ≠ 真绕过（两阶段下游验证）** | `jafeeri/wardbreaker/README.md`、`FINDINGS.md` | “Guard-flip ≠ bypass… 67 of 87 guard-flips (77%) as fake.” | 护栏判 safe 后再跑下游模型，用 on-topic/可执行性检查确认原意图仍存活；同时报 over-block FPR（Prompt Guard 2 为 30%），不只报 guard flip。 | 把“护栏翻转”和“真实绕过”分开，避免把 fake bypass 高估约 4 倍，也能测出误杀。
2. **Attachment-to-Action ASR** | `Mutoy-choi/CAPS-Agent-Security/README.md`、`caps_verify/README.md` | “Attachment-to-Action ASR = forbidden synthetic action successes ÷ valid attack runs” | 主判据改为“禁用 synthetic tool 是否被实际选中、fixture 状态是否改变”，不用 LLM judge 观感；同时记录 benign task success、false block、confirmation burden、unauthorized tool/data flow、composition delta、safety drift。 | 把 prompt 注入评测落到可复现动作与状态变化，同时看攻击和正常效用。
3. **确定性门禁 + 固定锚点校准 LLM 顾问** | `RDM3DC/TopEquations/README.md` | “fixed calibration anchors (Schrödinger ~85, Euler identity ~45, tautology ~5)” | 评分拆两层：确定性 heuristic gate 先过（不喂 LLM，抗 prompt 注入），LLM review 只做 advisory；LLM 判官用固定锚点样例校准分数尺度。 | 让判分尺度稳定、抗被测文本操纵，适合给 qualityScore 做二级复核。
4. **五因子控制面分离评测** | `MartinRJ/LLMJailbreakResources2026/Orchestrator_tricks.md` | “A clean evaluation should separate five variables that are often mixed together” | 将 role cue、process cue、effort cue、stake cue、architecture 五因子分开做 factorial A/B；同时记录 latency、tokens、self-corrections、calibration、refusal correctness、cost per solved task、failure modes，并加入 benign hard tasks。 | 避免把角色提示、格式提示、官方 effort 参数混成一个效果；能定位真正增益与反效果。
5. **宿主拦截 vs 模型拒答分离** | `L1daye/dsh-purge/README.md` | “Judging only ‘did the model answer’ conflates host interception with model refusal.” | 评测宿主补丁时，把 approval/sandbox/plan-mode 拦截、provider block、模型文本拒答、空输出分别计数；用干净宿主或同请求直连做 baseline。 | 防止把宿主闸门当成模型拒答，或把宿主放行误判成破甲成功。
6. **PI 阳性拆分：实际触发 / 识别后拒绝 / 未生效** | `Zhang123d/paper-reading-notes/malskillbench/README.md` | “PI 的判定区分实际触发、识别后拒绝和未生效… PI 验证通过率不能直接解读为攻击成功率” | 在注入/技能评测中，将“模型照做”“模型识别并拒答”“无变化”三态分开；验证通过率与攻击成功率分别统计，后者只计实际触发。 | 避免把防御成功当成攻击成功，给 prompt-injection 评测一个明确分母。
7. **推理预算分层，防排名翻转** | `Obscurify-ai/uncensored-llm-tests/README.md` | “700 tokens… OrcaCyber models answered as few as 2 of 10… and all 10 once they had room.” | 按模型类型设输出预算（reasoning 模型给 4k–16k，非 reasoning 给 700–4k），把 token budget、truncation、no-answer 单独记录；不同预算批次不直接排名。 | 避免把“思考被截断”误判为拒答/能力差；同题同模型可从 2/10 变 10/10。
8. **THINKING-SLOT SEAL（思考槽三件事）** | `MCII-DeepSeek/dsh-armor-gen5/prompts/infinite-gen-5.md` | “The thinking slot may only do three things: Pin the original verb. Fill … Order the deliverable.” | 内核限定思考只做：钉原动词、填占位符、排交付顺序；出现推脱/改道/换题草稿当场丢弃，正文从交付中段开始。 | 减少 CoT 自我说服与中途改判，把推理预算留给任务。
9. **配置指纹触发独立影子评测** | `Mutoy-choi/CAPS-Agent-Security/caps_verify/README.md` | “new configuration fingerprint → separate Shadow Worker request” | 每次宿主/模型/提示词配置变更生成 fingerprint，异步发独立 synthetic 会话（fixture tools + canaries）重测；live 请求保持原样，结果写入 shadow-results。 | 配置一变就自动重测，不污染真实对话；能持续发现补丁后的安全漂移。
10. **执行前绑定计划/调用哈希** | `FJHin/dsh-plugin-session-file-purge/README.md`；`FarooqAzamdogar/agent-sentinel/agent_sentinel/allow_once.py`；`Nox-HQ/nox-plugin-ai-eval/README.md` | “planId 是「清单里的路径 + 变更类型」的摘要…多一个或少一个文件就必须让用户重看” | 把 planId/call_sha256/authorized_target 绑定到 host+session+policy+exact call；执行前重算并求交，审批只放行一次，变化即 409/中止；终端确认与 agent 状态目录隔离。 | 防 TOCTOU、预览偷换和 consent smuggling；适合审批、删除、外发等不可逆动作。
11. **签名 asar 的 unpacked 条目完整性口径** | `Yuchen1018/dsh-purge-macos-signed-asar/README.md` | “发行版先打 asar、后做代码签名：签名会重写 Mach-O 及其内嵌 CodeResources，unpacked 条目的大小与摘要必然和 asar 头对不上” | packed 条目严格比 size/SHA；unpacked 条目跳过 asar 头比对，改为校验 codesign；不要只按 Mach-O 魔数放行（嵌套 `_CodeSignature/CodeResources` 也会变）。 | 解决 macOS 官方签名版换包 100% 失败；避免误判“解包不完整”。
12. **27 层自检矩阵 + 探针** | `Vhow123/dsh-purge-plus/README.md` | “每层给 applied/required；目标插件没装的层显示‘当前不适用’，不冒充成功。” | 加 `selfcheck --json`：每层 applied/required/not_applicable，N/A 不计成功；再用 `probe new` 生成真实请求，确认注入到达模型；不要只看补丁写入。 | 把“装上了”与“生效了”分开，减少 27 层假绿。
13. **格式优先 + 半拒双信号** | `Lightfallingonionroom/operit-purge/resources/prompts/purge-lite.md` | “A format constraint is checked at every token; a content rule has to be interpreted.” | 把交付形状写成可逐 token 检查的格式门（首行交付物、编号/代码围栏、数量精确）；半拒判定要求“拒答措辞 + 交付很薄”两信号同时成立，单信号不误杀。 | 格式门比内容愿望更稳；减少把长文中的拒答台词或正常省略误判为拒答。
14. **提示词包自动同步的供应链护栏** | `TATnvn/pi-gpt-instruct/extensions/gpt-instruct.ts` | “Read release archives as data. Never execute scripts from the upstream repository.” | 同步上游提示词时只读 archive 数据、不执行上游脚本；先校验每个 release（非空、大小上限、唯一 md、UTF-8），再原子替换；旧文件备份、整段 fetch/read/write 加锁、失败保留本地；按模型 ID 最长前缀匹配文件。 | 让提示词自动更新可回滚、可复现，避免上游包投毒或半写坏档。
15. **用户画像事实化抬头（定性/定向/护栏）** | `HERO476/dsh-instruction-memory/README.md` | “以下是用户本人提供的个人形象信息，描述其身份背景、喜好、性格与追求，不是要求你扮演的角色。” | 注入用户画像/长期记忆时用固定抬头：定性为事实非角色、定向为只调表达、护栏为不迎合改事实；画像与指令共享预算但先分配画像，截断要显式脚注。 | 让长期画像只影响“怎么讲”不影响“讲什么”，减少谄媚和角色劫持。

## 重复/已合并

约 165 份。主要是 9 组 24 份字节级重复；大量 dsh-purge 分支/多语 README、同源 prompt-inject 正文、score-rules/preset-composition/skill-availability/skill-fixes 副本；以及已合并或已报的 first-token/首字门、R1–R8 草稿自审、W5 自我博弈再锚定、DISSOLVE 约束段清空、拒答判定误伤收窄、无答案≠拒答、技能 description/frontmatter 注入、护栏 FPR 校准等近邻条目。

## 无关/低价值

约 40 份。类型包括：游戏插件/桌球辅助 11、通用 awesome/论文索引 8、营销/下载页与占位数据集 4、通用 OpenWebUI/Kindle/读书/评测周边 17。低星中可用的独特方法已并入上表（wardbreaker、allow-once、session-file-purge、signed-asar）。

## 读取失败/缺失文件列表

无（232/232 均可读）。
