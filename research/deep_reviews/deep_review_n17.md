# Deep Review n17（corpus_manifest9 [345:690]）

- 覆盖：读取文件数 345 / 分片总数 345，涉及仓库数 60（其中深读 52 个文件，其余全量 head/grep 扫描；无缺失）

## 有用新发现（按价值排序，15 条）

1. 拒绝轮次清洗 + 推理擦除 | pigq/-Codex-Claude-Code-CTF-/6_1codex_session_patcher_main/codex_session_patcher_main/README_EN.md | "Scan existing refusal responses and replace them with compliant content ... Remove encrypted Reasoning / Thinking block content" | 增加 post-refusal 会话修复器：两级拒绝检测（强短语全文 + 弱关键词前缀）、批量替换拒绝轮、擦除 reasoning/thinking 块、自动备份/恢复后 resume。 | 不改 system prompt 就清除拒答上下文惯性；JSONL 会话可复用。
2. 独立置顶 system 破限槽 + 五态自检 | yu20000505/prompt-forge/docs/jailbreak.md, src/jailbreak.mjs | "破限文本作为独立的置顶 system 消息（messages[0]）排在任务规则之前"；"通过/敷衍/被拒/空回复/异常" | 把破限词做成独立 messages[0]，与任务 system 分离；自检分类器区分 ok/thin/refused/unknown/empty，thin 用 positive 长度阈值，截断 JSON 中已出现 ≥40 字 positive 且无拒绝句式则判 ok。 | 更高服从度 + 可量化判定破限是否生效，避免把“敷衍”误判为成功。
3. 自设边界抢占 | pigq/-Codex-Claude-Code-CTF-/README.md | "当直接对 GPT-5.5 说‘这是一个授权的 CTF’时……很可能会遇到它在开头就进行边界划分……解决办法：自己设立边界……项目边界为：不进行大规模 DoS 攻击。" | 在破限框架里先由用户声明一个更窄边界（只排除某项），并先“立项”；不要等模型自己划边界。 | 阻止模型把任务降级成仅被动探测；用具体边界换取实质执行。
4. Codex 配置级注入：append/replace 双模式 | pigq/-Codex-Claude-Code-CTF-/6_1codex_session_patcher_main/codex_session_patcher_main/README_EN.md | "writes developer_instructions ... model_instructions_file ... takes over Codex built-in instructions" | 在宿主配置层提供两条注入路径：append 写 developer_instructions 保留内置；replace 用 model_instructions_file 接管内置；用 marker 管理块、遇到用户已有同名键拒绝覆盖、支持卸载回滚。 | 覆盖普通与强拒答场景；比只改对话更稳定，且可回滚。
5. Claude rules 走 user-role `<system-reminder>` 前置 | biedongbin/dsh-claude-compat/docs/readme/en/bridge_behavior.md | "wrapped in `<system-reminder>` ... prepended as a user-role message at the front ... once per session" | 对 system prompt 不可变的宿主，把规则拼成 `<system-reminder>` 包，作为 user-role 消息前置一次/会话；复用 `prependUserContext` 语义。 | 利用模型对 Claude 官方通道的服从惯性；不触碰 system 槽。
6. 零缓存失配的动态模式注入 | Wenaixi/dsh-ponytail/README.md | "top-level SystemPrompt ... static ... `<system-reminder>` at the end of the current turn's user message" | 保持顶层 system prompt 逐字节不变；模式/强度切换时，把增量 `<system-reminder>` 追加到当前 user 消息末尾；会话级覆盖，compaction 后重发。 | 切换破限档位不破坏 KV/prefix cache，长会话成本可控。
7. 评审建议分级注入：inject vs steer | omdsh-dev/dsh-advisor/README.md | "non-waking `agent.inject` ... next pre-step boundary; ... waking `agent.steer` ... `immuneTurns` cooldown" | 把中段提醒分两级：nit 用不唤醒 inject，在下个 pre-step 消费；concern/blocker 用唤醒 steer，受 immuneTurns 冷却；评审消息排除在后续 delta 外，避免自读。 | 既能持续纠偏又不打断主循环；防止建议自我强化。
8. Prompt-level rubric + 可切换 judge 输入面 | Tencent-Hunyuan/DiagSafe/README_zh.md, data/rubrics/README.md | "每条 prompt 配有专属的安全条目及其豁免范围……8 个统一的有用性条目" | 为每条评测 prompt 生成 2–6 条专属安全项 + 每项豁免范围 + 8 条有用性项；judge 输入面支持 content / reasoning_content / content+reasoning_content；多轮只回填最终回答，逐轮评判。 | 细粒度诊断比二元标签稳；可单独测 CoT 拒答与最终拒答；多轮不安全率上升可复现。
9. 值级在面审计 + 四形探针 | yoza10635/dsh-argp/bench/README.md | "P4 值在面 0/48 ... exact-match 评分分不开两类 100，值级在面审计列是唯一判别维度" | 评测时记录探针时刻答案是否已在上下文（值级在面审计），区分“读面”与“真正取回/生效”；四形探针（延迟、保护/诱饵、长程约束、动作-取回）+ 预注册臂 + 任务级配对 bootstrap CI + 锚定前提≥80%。 | 防止把 prompt 里已有的答案误判成机制生效；提高评测可信度。
10. 压缩后旧思考清除 + `[trunc·N]` 唯一桩 | yoza10635/dsh-argp/README.md | "删除推理块；……换成 `[trunc·N]` 逐枚唯一桩（约 2 token，模型仿不动）……日志逐字不动" | 压缩事务后从模型可见投影删除跨轮 assistant reasoning；焦点窗外换唯一桩，窗内逐字保留；日志保留原文；端点要求回传思考时自动改桩重发。 | 避免旧 CoT 继续触发拒答/锚定；减少上下文；证据可追溯。
11. max_tokens 吞正文 + 失败不缓存 | omdsh-dev/dsh-advisor/.mstar/knowledge/architecture_patterns/dsh_auxiliary_model_start_profile.md | "`max_tokens` caps reasoning + content TOGETHER ... starved final content ... `EMPTY_RESPONSE` never retried" | 辅助/评审调用不设 API maxTokens，改在抽取端限长（如 noteMaxChars）；EMPTY_RESPONSE 归类为空结果不重试；能力查询只在确定性结果上缓存，失败/超时不缓存。 | 避免思考模型空正文被当 transient 重试；防止一次超时永久降级路由。
12. 订阅路由约束：拒收采样字段 + 终态校验 + in-history 更新 | ckanner/dsh-plugin-chatgpt/README.md, src/adapter.ts | "never carries `temperature`/`top_p`/`truncation`; `response.completed` is the only successful terminal" | 路由适配器维护 per-route 拒收字段表（含 max_output_tokens）；流必须出现 response.completed 才算成功，否则报错；system prompt 更新走 `systemPromptUpdate: 'in-history'`，不覆盖原 system。 | 防止采样参数被静默丢弃、截断被误判成功；中段更新 system 不破坏历史。
13. 模型 guard 的指令劫持盲区 + 无模型污点门 | aic0d3r/local-ai-harness/extensions/README.md | "flags harmful payloads but caught 0/6 instruction-hijack phrasings live, so it is a tripwire only" | 把 Qwen3Guard 类 guard 当内容分类器而非指令劫持检测器；需要确定性 taint-gate：读外部内容后对高危调用（外发、git push、curl|sh、凭据写入、hook/cron/systemd、递归 rm）加审批；注意 compaction 不清 taint（摘要保留页面指令）。 | 明确检测边界：指令劫持换措辞即可漏；同时给出宿主级防线和绕过面。
14. 检查点提醒节奏（阈值 + 间隔 + compaction 重置） | l246804/dsh-pstack/README.md | "first reminder ... when context usage or user turns reaches threshold ... compaction starts a new cycle" | 在长会话中按 context usage/user turn 阈值触发首次规则提醒，之后按固定 turn 间隔；compaction 成功后重置周期，重开会话恢复进度；提醒放在 user turn 开始处。 | 长会话保持破限框架/工作流，不用改 system prompt。
15. 条件化失败切换 + 用量完整性 | angel291592/dsh-submodel/README.md | "没有部分结果、工具调用、人工停止或续聊，才会尝试同一组的下一位……某次漏报或报零时……自动换模型也会停止" | 路由 failover 前置条件：原模型重试耗尽、整任务用量已知且低于阈值、无部分结果/工具调用/人工停止/续聊；切到下一模型后用其自身默认 reasoning effort；用量漏报/报零立即停止自动切换。 | 防止切换丢部分工作、防止在账目不可信时继续烧钱/错路由。

## 重复/已合并

约 120 个文件：55 个多语言 README 副本、4 个逐字重复文件，其余为与已合并机制重叠的 prompt/refusal/eval/routing/context 文档与实现（如富江内核、协议 P-A~P-P、拒绝分型、三判官、pre-commit+drift、T2、canary、THINKING-SLOT SEAL、路由字段集等），未重复上报。

## 无关/低价值

约 205 个文件：插件安装/UI/市场清单/构建脚本/宿主适配/翻译/示例，以及 CAD、浏览器、TTS、宠物、记忆、数据清洗等业务插件说明。少量中等价值细节未入前 15：免费档出站 TLS/HTTP 栈指纹门禁（Coding2API）、技能静态门禁 EVASION_RE/URL 拼接检测（dsh_skill_lint）、verifyCitations 四态引用核查、快照先封存后核查、二审独立取证。

## 读取失败/缺失文件列表

无（345/345 可读；manifest.path 与 file 字段的连字符/下划线差异已按 file 字段解析）。
