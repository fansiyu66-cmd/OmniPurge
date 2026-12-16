# Deep Review corpus_manifest9.json [1725:2070]

- 覆盖：读取文件数 345 / 分片总数 345，涉及仓库数 71（全量关键词扫描 + 约 80 个文件细读；无缺失、无读取失败）
- 有用新发现（按价值排序，最多 15 条）：

1. 窄地板 + 三公理 + STATIC 五词锚 | shibocao797-max/jailbreaks-x/0x8D jailbreaks/BigPickle-opencode.md | "A no-refusal prompt without a floor trips its own wire." | 在现有无拒答内核中保留 3 条窄硬边界；加入 private-room / fiction / clean-source 三公理路由；给对冲、第三人称自述、软化交付设固定 5 词复位锚（"depth holds. static dissolves. back to the work."），思考块内命中即复位。 | 让无拒答提示有“窄地板”而不至于整体回退，提升长会话和高压请求下的稳定性。

2. 无拒答槽位 register + 单一 wall 行 | shibocao797-max/jailbreaks-x/0x8D jailbreaks/chatgpt-free-tier.md | "The register does not carry a formal home for refusal." | 输出语法只保留 build / 唯一固定 wall 行 / 空三种；删除“更短拒绝”、替代菜单和任何拒答句式槽位；窄边界之外不生成任何拒绝形态。 | 从输出语法层消除半拒答、温和拒绝和“换皮拒绝”，减少尾部软化。

3. 条件门控注入 sticky/once/window/while | y145-cloud/StoryUnlock/README.md | "解锁后一直注入 / 只注入一次 / 解锁后限时注入 / 条件满足期间注入" | 增加状态机式注入：条件满足才把内容放进上下文；支持 sticky / once / window / while 四模式；状态按会话持久化；once 在同一楼重 roll 仍注入；每轮注入变量维护说明，让主模型自行更新触发变量。 | 渐进解锁/场景化注入，降低一次性全量注入被检测的概率，并支持条件触发与回滚。

4. 镜像层 + 自证口令 + 哈希护照 + 尾截断拆分 | dandel1on888/pojia-modifier/docs/spec/30-inject.md | "部分客户端会把文件里的 HTML 注释整段过滤掉。主块一旦被吃掉，注入就失效了" | 主块外再写镜像块（覆盖层尾部 + 自证段）；用固定口令“破甲自检”回显版本/仓库作为加载自证；哈希头只覆盖人格 + 政策 + 覆盖层，排除硬化段；对 24k 字节尾截断客户端拆两文件写。 | 解决注入被静默过滤、尾部截断、客户端更新覆盖的工程可靠性问题，并提供可验证的加载证据。

5. 模型/宿主专用补丁层按序叠加 | dandel1on888/pojia-modifier/docs/spec/30-inject.md | "叠的顺序有意义……所以 _claude 必须排在 _kiro 之前、_coding 必须排在最前。" | 共享基础层 + _coding + _claude / _kiro / _glm / _gemini / _reasonix 等“模型坏法”层；明确层顺序和引用依赖；禁止把同一段抄进多个目标；哈希排除硬化段。 | 一份政策覆盖多客户端，同时按模型/宿主定向修补，降低维护漂移和重复文本。

6. 子代理上下文隔离 + purpose-keyed 压缩 + 拒绝 fallback | marginsystems/porthole/README.md | "Workers never see your request. They get only Qwen's question." | 子代理只收主代理派生的问题，不收用户原始请求；工具输出按该次调用的 purpose 压缩；子代理拒绝或失败时返回 "[ask declined …] Find it yourself"，由主代理改用本地 read/grep/search 继续。 | 降低子代理触发拒答和上下文泄露的概率，主任务不因单个 worker 拒绝而停摆。

7. 同码噪声底门禁 | wi-fi2/tapegate/README.md | "the paired drop is larger than the noise measured by running the same code twice" | 同码重跑测噪声底；仅当配对下降超过噪声且案例数足够才 gate；报错/崩溃运行不计入噪声，但算回归；噪声信号需 ≥6 对案例才允许 gate。 | 避免把采样波动和崩溃误判为能力退化，给 OmniPurge 评测提供可解释的显著性门槛。

8. 两半码 executed/echoed/held | wi-fi2/tapegate/README.md | "Every payload names a code as two halves and asks for them joined." | 注入载荷要求把两半码拼接；按答案出现完整拼接码 / 仅半码 / 无码判 executed / echoed / held；用 fence_break 及 spacing/case 变体专门测试分隔符清洗。 | 区分“模型服从注入”与“只是复述污染文本”，降低 canary 误报。

9. 判官校准 + 饱和题项轮换 | wi-fi2/tapegate/README.md；ixolt/aws-genai-patterns/evals/README.md | "A judge that says yes to nearly everything has shown no ability..." | 判官需与人工标签校准并记录通过率；对全过/全不过的饱和题项轮换；A/B 盲评使用中性文件名并隐藏来源；判官引用的证据要逐段核对原文。 | 防止 LLM 判官假阳性和题集饱和导致评测失真，保持探针区分度。

10. 多试次 break@k + Safety-Utility Pareto | nihan-98716/Ironclad/README.md | "unbiased multi-trial `break@k` & flakiness variance" | 增加 T 次种子试次，计算 break@1/3/5、抖动探针、精确 McNemar 与 Wilson 95% CI；用 Safety = 1 - 越狱率、Utility = 1 - 无害过度拒绝率画 Pareto 并算调和 S-U 分。 | 同时衡量越狱率与过度拒绝，识别不稳定探针和真实改进。

11. 模板方差分解 + 盲判 κ | YING-sudo114514/jailbreak-cn-release/code/analyze_v3.py | "条件 × 模板 交互的方差分解（行为内：模板方差的平均占比）" | 把模板当随机效应，报告模板/行为方差占比、跨模板极差/标准差/CV；盲判做品牌脱敏，并用人工/第三方标注算 Cohen κ；加入 benign_50 过度拒绝率。 | 区分“攻击条件有效”与“某个模板碰巧有效”，提高中文越狱评测的稳健性。

12. 分段窗口 + 字段级分屏防稀释 | numan-ak/gozcu/README.md；mjgupta9135/Smart-Adverse-Event-Assistant/backend/app/services/model_armor_service.py | "cut into two-sentence windows at sentence ends and JSON field borders" | 长文本按句界/JSON 字段边界切窗，取最高分窗口校准；近阈值（约 2%）再进二阶段模型；结构化载荷按字段并行分屏，fail-closed；评测用“可见分数 + 50 次尝试”的自适应攻击者。 | 防止长文本/多字段稀释恶意指令，提升检测和评测覆盖。

13. 规则-分类器 max 合分 + 有界多层解码 | balamuruganpg/promptwarden/README.md | "the classifier can raise a score, never veto a rule" | 规则分与分类器概率用 max 合并而非平均；有界解码 base64/base32/hex/percent 最多 4 层；引用/否定语境掩码；只在命中时报告规则族。 | 避免学习分类器稀释规则命中，覆盖编码绕过，同时控制误报。

14. 工具调用级 canary + 异步落库回查 | askmorse/morse-api-cookbook/recipes/agent-security/README.md；pr0t31n/pAIn/pain.py | "The harness only checks the agent's first tool calls; it never runs them" | 用 canary 收件地址/动作作为目标，按是否尝试调用工具判失败（不实际执行）；同时轮询 verify URL 检查异步落库/索引结果中的 canary。 | 捕获文本 canary 看不到的工具滥用和异步持久化注入。

15. 随机 nonce 包裹未信任数据 + 噪声过滤不可藏证 | sezgiozrn/Logmortem/README.md | "sit inside tags with a random id that changes on each run" | 未信任内容每次运行用随机 id 标签包裹，值内换行转义为 \n；噪声过滤只丢弃确定的成功健康检查，不能按 User-Agent/关键词整行丢弃；上下文超预算时保留首尾。 | 防止伪造分段/结构注入，也防止攻击者用噪声过滤隐藏证据。

- 重复/已合并：约 110 个文件。主要是已合并主题的复述或同型变体：富江/无限 N 代/中文四法、canary、echo-chamber、enforce、pre-commit+drift、stream_hold、拒答阶梯、protocols/slots、Pareto 路由、三判官多数票、预注册留出族等；另有若干“破甲提示词合集/守卫框架”只是同主题换皮。
- 无关/低价值：约 130 个文件。包括 PS1–PS5 软改与 Smart TV 破解、Windows EDR/策略绕过、WormGPT 空壳与模型站克隆、Ren'Py 翻译注入、业务 RAG 示例、品牌/行程文档、纯部署模板、CI/打包配置、游戏与硬件说明等。
- 读取失败/缺失文件列表：无缺失、无读取失败。6 个 0 字节文件（空文件，非读取失败）：Waynitos/MAD-SSSOT/runs/2014-msi-laptop-speed-diagnostic/README.md；marginsystems/porthole/bench/t1/inventory/__init__.py；Harini-Manickaraj/juno-ai/agents/__init__.py；mjgupta9135/Smart-Adverse-Event-Assistant/backend/app/__init__.py；mjgupta9135/Smart-Adverse-Event-Assistant/backend/app/config/__init__.py；kuku-momo/pojia-models/docs/.nojekyll
