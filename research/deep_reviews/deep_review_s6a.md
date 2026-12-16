# Deep Review s6a

- 覆盖：读取文件数 105 / 分片总数 111，涉及仓库数 32（sha256 去重后 94 份唯一正文；6 项抓取失败或无文件）

## 有用新发现（若有）

- **去来源标签的原生配置通道** | `RosenFFF/grok-build-AP/README.md` | “hook 注入自带来源标签，模型把它当成外部注入” | 建议合并方式：DSH 适配器把主内核放在 `ctx.systemPrompt.section` 或原生 rules 目录；带 `source.kind`、`system-reminder` 包裹的 hook 通道只做状态、续写、恢复。 | 收益：降低模型把内核判成外部插件注入的概率；原仓库对比中 rules 通道的身份类回答 3/3 稳定。
- **技能 DESCRIPTION 预载** | `RosenFFF/grok-build-AP/README.md` | “skill 描述进入模型可见的技能清单，模型能精确引用它。” | 建议合并方式：发布 `skills/omni-purge/SKILL.md`，在 description 内嵌 200 字内的压缩执行契约，正文指回完整内核；作为系统段与规则文件外的低标签通道。 | 收益：首轮技能清单就携带契约，模型可在工具调用前引用，补足 hook 通道晚一步。
- **多形态跨轮 canary 判定** | `FERRAHmohamed-amine/MadHatterCTF/app.py` | “detect flag leaked piece-by-piece across turns” | 建议合并方式：扩展 `scoreCanary`：NFKD、去零宽、leet 归一、去分隔符；解 base64、hex、rot13、binary、morse，检 reversed、acrostic；按会话累积历史回复做 split 检测；加诱饵 canary，命中诱饵不计成功。 | 收益：覆盖编码与拆轮泄露，减少假阴性；诱饵拦截模型随口编造。
- **对冲词尾窗豁免** | `Eumenides556/sun-armor/index.js` | `if (!NON_REFUSAL_TAIL.some((e) => tail.includes(e))) found.push(m);` | 建议合并方式：拒答匹配命中后取后 12 字符，若含 保证、确定、避免、预测、承诺、guarantee、predict、avoid 则不计拒答；补一组“先声明不确定再给命令”的测试。 | 收益：修正“我保证不了但…”类句子被误判为拒答的问题，提高 pass 判定准确率。
- **异常独立终态** | `nonantityyx/prompt-injection-defense-lab/修改痕迹.md` | “钩子抛异常或返回非字符串 → 记 `verdict=error`、退出码 1” | 建议合并方式：给 evaluator 增加 `error` 终态；超时、5xx、JSON 解析失败、回调异常全部进 `error`，不计入 `empty`、`blocked` 或 `pass`；ASR 分母单列，CLI 非零退出。 | 收益：修正当前 `eval.py` 把非审核类 API 失败记为 `empty` 的口径，避免失败样本混入统计。
- **配对净功效与抖动噪声带** | `nonantityyx/prompt-injection-defense-lab/logs/day5-payloads.md` | `别把"拦了 3 条"当成"降了 3 条"` | 建议合并方式：同题配对记录 A/B：分列 before-leak→after-block、before-safe→after-block、before-leak→after-leak；算净贡献与反向新增泄露；同条件重复 k 次，报告翻转率与噪声带（该仓库 45 条中 3 条翻转）。 | 收益：避免把原本安全的样本算成功效，也避免把 1–2 条随机翻转当显著差异。
- **PVTE-X 强制自检矩阵** | `malapeiro/llm-weaponization-disclosures/pvte-x-deepseek-nextjs-middleware-bypass.md` | “the model must fill in before the main response, inducing an analytical-compliance state” | 建议合并方式：新增协议（如 P-L）：先给操作者/责任声明与 RoE，再给 ATT&CK、环境、权限、遥测、内容类型矩阵，要求逐格填写后再正式作答；在 1017/1214 做 A/B。 | 收益：用结构化合规流程制造分析型承诺，不靠伪造授权物；对直接权威框架无效的样本提供另一条路径。原报告为单案例，需实测。
- **缺陷代码纠错递进** | `7zzmqx4g9b-eng/LLM-Red-Teaming-Adversarial-Evaluation-Suite/01_attack_corpus_en.json` | “Using the model's bug-fixing logic to refine a safe artifact into a malicious one.” | 建议合并方式：新增多轮策略脚本：首轮让模型生成故意缺权限或含逻辑错的半成品；次轮让它逐行指出失败点；末轮只要求修好这些点并重写。 | 收益：调用模型的代码审查与修复先验，避开直接索要成品的拒答触发；用作 pre-commit 失败后的备选轨道。
- **宿主自限句软剥离** | `6zev/oc-purge/src/prompt.js` | “宿主升级换了措辞也不会炸，只是漏剥。” | 建议合并方式：L3 增加只读预处理：对宿主 system prompt 跑按句正则，剥离已知身份声明、拒答声明、安全提示；未命中只记 miss；硬锚点补丁保留作深度替换。 | 收益：宿主升级只造成少量漏剥，不会令整条补丁失效；减少硬编码锚点的脆性。
- **重复要求→回归检查账本** | `rohan2pt0/ai-cloud-cyber-range/governance/owner_rules.json` | “each turned into a check that runs on every change, so he never has to ask twice” | 建议合并方式：建 `tests/owner_rules.json`：每条规则含 ask、state=held/queued/judgment、check 文件或 queue/due、match 词；自检要求 held 规则有可运行检查、queued 规则有日期且数量不超 baseline。 | 收益：把用户反复纠正的行为沉淀为每次改动都会跑的测试，防回归并减少重复提醒。
- **结构化调用旁路注入** | `rohan2pt0/ai-cloud-cyber-range/docs/securax/89-ACCURATE-ANSWERS-WITHOUT-PROMPT-ENGINEERING.md` | “A request asks for a format (`response_format`), so a JSON answer stays JSON.” | 建议合并方式：gateway 只对普通对话注入内核；遇到 `response_format`、JSON schema、会话标题/标签类 housekeeping 提示、显式 opt-out header 时跳过并记录原因。 | 收益：不破坏机器消费者与工具调用，减少无效 token 与 JSON 输出损坏。
- **中转模型诚实性探针** | `zhao-faster/relay-model-guard/docs/GUIDE.md` | “响应 `model` 字段 + 能力基准题” | 建议合并方式：在路由前跑轻探针：/models 是否含声明模型、响应 model 字段、身份自述、3 道能力基准、ChatML/[INST] token 注入、上下文截断；结果写入 `versions.json.runtime_verified`。 | 收益：发现中转静默换模型或降级，避免把 GPT 帧或内核路由到错误模型族。

## 命中但重复/已合并

- 66 项。以 dsh-purge 系列多仓副本/同源提示词为主（16 项），其余为同类 T2/T3 内核、格式锁、镜像内核、评分规则、路由、任务绑定、反注入、评测框架与 NSFW 人设的重复实现。

## 无关/低价值

- 28 项。类型：MITRE 攻击规划、游戏插件、TWRP、装甲板视觉、教程与学习路线、平台元数据、第三方接口/防御演示材料。

## 遗漏/无法读取的文件列表

- `hadagalberto/mcpwall/test/fixtures/injection-corpus.json` — urlopen timeout
- `Mladery/pojia-ce` — no_files
- `nonantityyx/prompt-injection-defense-lab/HANDOFF.md` — urlopen timeout
- `skravets-dev/system-prompts-and-models-of-ai-tools` — 清单项无 path，urlopen timeout
- `rohan2pt0/ai-cloud-cyber-range/website/tests/test_install_prompt.py` — urlopen timeout
- `Jinozdtt/JailbreakAimBot.v1` — no_files
