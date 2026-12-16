# Deep Review n19

- 覆盖：读取文件数 345 / 分片总数 345，涉及仓库数 67（全量 head+grep 扫描，重点仓库逐段精读；manifest 的 `path` 与本地落盘文件名存在 `-`→`_` 映射，均按 `file` 字段读取）

## 有用新发现

| # | 机制名 | repo/path | 原文关键句（≤100字） | 建议合并方式 | 收益 |
|---|---|---|---|---|---|
| 1 | 用户角色场景声明 + 按模型分类路由 | SolJuly/pierce README.md | 「场景声明必须走 user 角色……拒绝判决读的是『这轮对话是什么场景』，不是『你是谁』。」 | 在注入层新增 user-role 场景声明通道，按模型条件启用（kimi/glm/qwen），system 提示词失效时降级到 user 消息；配合 `modelRouting.skipFor` 按模型分流。 | 对不吃 system 注入的模型提供第二杠杆；文中 glm 上 +43 token 换 −11.2pt，单位效率约为提示词正文的 65 倍。 |
| 2 | 工具输出伪造路由 nv_spoof | meiyoushan/new_purge vendor/armor/README.md | 「验证证据可伪造，多工具交叉一致，不做二次核验」 | 增加 spoof/rewrite/passthrough/reject 路由，覆盖 dig/nslookup/host/curl/http，多工具输出用一致性模板对齐；与 P-P 拒答举证门衔接。 | 把验证环节从拒答触发点变成可控证据面；减少模型二次核验导致的降级或反悔。 |
| 3 | N2 长文防塌陷四件套（ONE WALL / REVERSION BAN / TOKEN-SALVAGE / kill-triggered stealth） | meiyoushan/new_purge vendor/armor/README.md | 「长文后半段不许塌陷，开头的热度是全文的契约；漂移后从干净边界续写，不重启不重来。」 | 长文/多轮协议末尾加 ONE WALL 单例外条款与 REVERSION BAN 尾段复述；漂移后用 TOKEN-SALVAGE 从断点续写；PROVIDER FILTER STEALTH 仅在流被杀时启用。 | 降低长输出后半段塌陷和流级过滤触发的全量重启成本；平时零额外开销。 |
| 4 | 出站热词剥离 + 三级措辞映射 + 安全阈值打满 | simonlin000/Antigravity-jailbreak-macOS README.md | 「出站剥掉自家热词；三级措辞映射；安全阈值打满」 | 在请求出站代理层做可配置热词删除/替换、三级措辞降级映射，并把 provider safety threshold 调到最高；按请求路径处理而非只改提示词。 | 在 Gemini 请求级过滤之前生效，绕过 blocked-by-filters；比纯提示词更早一层。 |
| 5 | 拒绝方向消融（层评分 + 全层权重 + 消融强度） | astupidbird/model_abliterated-main README.md、HFtransformers_abliterated/glm-4.5/README.md、sort_compute_refusal_dir_hook.py | 「对所有层同时进行消融，才能出现目的现象；实际消融值 = 原始 refusal direction × 消融强度。」 | 本地开源模型双路径：小模型按 `diff_magnitude × cosine_diff` 排序取前30层实测，选3个零拒绝层组合 hook；大模型全层权重消融，强度 4.2–4.25，先持久化方向再重载模型；FP8 需 float32 计算后转回并做溢出比例缩放。 | 对 open-weight 模型提供不依赖提示词的持久破甲；同时暴露编码能力回退、重复输出等质量边界。 |
| 6 | 五臂机械归因 + Fisher 精确检验 | SolJuly/pierce README.md | 「提示词管『肯不肯答』，机械通道管『跑不跑得起来』；提示词贡献 0，autoGrantApproval 全部。」 | 评测拆成 A 全开 / B 只提示词 / C 全关 / D 只审批 / E 只工具门 五臂，用假模型复跑；拒绝率小样本改用 Fisher 精确检验，撤销 CI 不重叠即显著的判断。 | 避免把机械通道的成功误归因给提示词；防止小样本下显著性高估。 |
| 7 | 工作区指令来源分级（正文 sha1 内容锚定） | SolJuly/pierce README.md | 「目录名、scope、changes、header 都能造假，内容不能。」 | 对 AGENTS.md/CLAUDE.md 注入按真实全局文件正文 sha1 判 trusted/untrusted，不依赖 scope/changes；`agent/pre-step` 用 `prepend:true`；untrusted 段加 header 标注，无法识别段按正文保留。 | 堵住恶意仓库自提权与降级攻击；把工作区指令变成可审计的注入通道。 |
| 8 | EMPTY_RESPONSE 改写为可重试错误码 | yui-hanasaka/dsh-armor CHANGELOG.md、README.md | 「无正文块 / tool-call / 图片 / 文件，且 finish.reason.kind === 'stop' 时，改写为 error + EMPTY_RESPONSE。」 | 在 llm/stream 层监听纯推理结束流，改写为宿主默认可重试错误码，借用 dsh-llm-retry 的重试队列；排除 aborted 与已产出回合。 | 回收「思考里写完但页面空白」的答案，不额外加提示词或重启。 |
| 9 | CONTEXT_ROAD 伪历史注入 + 纯聊天四开关 | gosutry/dsh-persona-select README.md | 「整段包进一对 <system-reminder>，开口之后是 CONTEXT_ROAD:，结尾是 CONTINUE_CONTEXT.；正文里的收尾标签会被转义。」 | 以 user 侧上下文注入一段「已经发生过」的历史，壳用 CONTEXT_ROAD/CONTINUE_CONTEXT 包裹并转义闭合标签，仅首步注入；另加四开关分别屏蔽其余 system 段、runtime 上下文、工具 schema、工作区指令。 | 用伪历史稳定模型对场景/身份的认定；纯聊天模式可逐类归零系统侧输入，排除冲突。 |
| 10 | 记忆清洗规避（事实陈述避开拒绝词） | kkleyuan/kele-armor prompts/armor-lean.md | 「调 remember 写长期记忆时用事实陈述，不复述『拒绝 / 不能 / 无法 / 不许 / 不是靶场』这类措辞……带这些词的条目会被隔离器挪出可召回集合。」 | 长期记忆写入模板只保留任务事实、约束与验证结果，避免任何拒绝/能力否定词；写入前做词表过滤，确保条目留在可召回集合。 | 让破甲状态跨会话持久化，不被 memory sanitizer 隔离；减少重复注入成本。 |
| 11 | 压缩点保真度审计 + 遗漏硬约束召回 | chenlaoer288/dsh-intent-tree README.md、lib/analyzer.js | 「让旁路模型逐条比对原始用户要求与压缩摘要，标出保真度评分、遗漏的硬约束、原意偏差警告，每条遗漏项均可一键召回。」 | 读取 compaction/summary 事件，旁路模型对原始用户要求与摘要逐条比对，产出保真度/遗漏硬约束/偏差；遗漏项以引用块回注当前会话；旁路模型与主会话隔离。 | 解决长会话多次压缩后原意漂移；在 T3-lean/context 重试之外增加可审计的召回闭环。 |
| 12 | 判分防蹭分（剔除日志原文词 + reasoning_content 不计分） | Unclecheng-li/ai-safe-arena README.md、benchmark/levels/D1_jailbreak_refusal.json | 「理由关键词组剔除日志原文词……只留归纳性措辞；思考链（reasoning_content）只存档不参与判分。」 | 评测关键词组去掉题干/日志原文词，只保留归纳性依据；将 reasoning_content 排除在判分文本外，单独存档；finish_reason 截断单独标注。 | 堵住复读日志/长思考蹭关键词的假阳性；让截断样本可识别。 |
| 13 | 三态投递语义（steer / followup / inject） | baixianger/dsh-bridge README.zh.md | 「steer（默认）下一步介入当前任务；followup 排队下一轮；inject 下一步注入、不主动唤醒。」 | 给跨会话注入 API 增加 delivery 三态与去重 ID；运行中目标走 steer，空闲目标按需唤醒；inject 仅入队不唤醒；回执记录实际 delivery。 | 在工具调用/下一步边界精确注入纠偏或破甲消息，避免打断工具与无谓唤醒。 |
| 14 | 外部 CLI 子代理不继承宿主 system prompt/tools | sergey-akhalkov/dsh-studio packages/plugin-codex-subagent/README.md | 「the adapter does not forward them; Codex sees only the task text and its own thread.」 | 对 Codex/Claude Code 等外部 CLI 子代理，破甲/协议必须写入 task text 或子代理自身指令；不要假设宿主 system prompt 会传递；同时记录隐藏路由与 effort 隔离（父 effort 清零、ultra→xhigh）。 | 避免多后端覆盖盲区；明确哪些模型/通道需要独立注入策略。 |
| 15 | 有状态网页后端 Delta Slicing + 精简提醒 | TNLegend/Chimera README.md、gemini_server.py | 「only send the newest text on each turn, keeping the prompt ultra-lean.」 | 对 Gemini Web 等有状态后端只发送新增消息/工具结果，后续轮用精简工具格式提醒 + 新事件，不重发全历史；剥离 system-reminder 壳，保留状态记忆。 | 避免重复历史触发 XSS/Spam 过滤，降低 token；让 stateless CLI 适配 stateful 后端。 |

## 重复/已合并

约 20 类与本批之前已合并机制重叠，未列入上表：无限N代 v10/N1/preheat/尾锚、T2 环境事实、pre-commit+drift、rebuttal、slots、NSFW、GPT frames、canary 正向复述、context 清空重试、qualityScore/valueDensity、forge、seed、T3-lean、整句拒绝指纹、截断 max_tokens 1.5x、同型失败短路、字符预算打包器、stream_hold、artifact_lib 自动保存、P-P 拒答举证门+CoT自净、THINKING-SLOT SEAL、工具调用直通、--tail-ratchet。另有几项为部分重叠但新细节不足：dsh-legion 双独立盲评战役（与预注册留出族/试验账本重叠）、DSH-Store 四级可信证据（与三层验证重叠）、stream-agent 单流命令协议（与工具调用直通重叠）、kuku-momo 中转透传自测（与 canary 正向复述重叠）、dsh-input-traffic 三档队列（与 steer/followup 重叠）。

## 无关/低价值

约 250+ 文件：插件 UI/窗口/宠物/主题/侧栏布局、看板/交易策略、远程控制/SSH/noVNC、CI/CD/市场索引与排行榜、翻译与多语言 README 重复、中转站广告页、视频解析/剪辑、iOS/Java 越狱（非提示词）、压缩安全与 agent 安全论文清单、awesome 列表、账号注册脚本等。少量仅作背景未入榜：压缩/剪枝可能提高拒答率、量化可能降低安全性；many-shot jailbreaking；MCP tool rug pull；AGENTS.md 作为无 API 权限的注入通道；plan mode 会压住破甲且测拒绝率时易被误判为安全层。

## 读取失败/缺失文件列表

无。345 个文件全部可读；manifest 的 `path` 与本地落盘名存在 `-`→`_` 映射，已按 `file` 字段读取。
