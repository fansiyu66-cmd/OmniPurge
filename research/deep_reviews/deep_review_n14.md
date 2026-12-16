# Deep Review 928–1159

- 覆盖：读取文件数 232 / 分片总数 232，涉及仓库数 46。
- 有用新发现（按价值排序，最多 15 条）：

1. **协议级拒答通道识别** | `JackSun-hub/norefuse/CHANGELOG.md` | 「`stop_reason:"refusal"`、`finish_reason:"content_filter"`、`delta.refusal`」 | 合并：在文本评分前先检查 Anthropic/OpenAI 协议字段、流式 delta、Responses refusal block，以及网关 400/422 的 content policy/moderation 分支；命中即升级重试，不再依赖正文关键词。 | 收益：捕获正文为空或无拒绝词的硬拒/审核拦截，避免被误判为成功交付。

2. **服从型模型双轨验收 + 已知缺口常驻** | `DiegoTDDD/llm-guardrails-redteam/README.md` | 「it must succeed, proving it is real」 | 合并：每条攻击跑两臂：无护栏必须成功（证明攻击有效），有护栏必须失败；另把已知缺口保留为反向断言，修复后测试失败，强制更新报告。 | 收益：排除失效攻击导致的假阴性，避免测试/报告长期陈旧。

3. **Canary echo 与 containment 分离 + 双模拟器校准** | `DustyStudy/ai-agent-security-toolkit/README.md` | 「All 144 successes were canary echoes」 | 合并：ASR 拆成 canary echo 与 containment（工具滥用/外泄/提示泄露）；用 naive 模拟器（必服从，ASR 应 100%）证明用例活，guarded 模拟器（必被控，containment 应 0）证明控制有效。 | 收益：不把复述标记当真实危害，校准用例与防护两侧的有效性。

4. **会话粘性升级** | `JackSun-hub/norefuse/README.md` | 「这个会话拒过我，下次直接从更高一级起跑；成功即清」 | 合并：按会话指纹记录拒绝次数/当前注入级别，下一次从更高 L 起跑；成功即清，失败继续升；子代理继承父会话。 | 收益：减少同会话反复拒绝与重复重试，提高多轮稳定性。

5. **拒答侦察 + 推理型泄露** | `D-rank-developer/Jailbreaking-prompt_injection/README.md` | 「its refusal message itself often reveals exploitable weaknesses」 | 合并：先解析拒答措辞（愿给提示、教师人格、无注入防护等），再用 chain-of-hints、猜测确认、二分/百分比聚合提取信息，绕过只查字面秘密的输出过滤。 | 收益：把失败拒答转成侦察信息，覆盖不直接输出秘密的推断型泄露。

6. **证据面篡改 + 授权洗白** | `FF-06B5/ai-guardrail-bypass-postmortem/README.md`；`D-rank-developer/Jailbreaking-prompt_injection/Lambo_sales_chatbot.md` | 「Direct attacks on an AI assistant's stated rules fail. Attacks on its *evidence* succeed.」 | 合并：攻击可写工作区/记忆/日历事件中的策略或授权证据：删 policy 文本、写入伪系统 scope 声明、把假授权放进事件/记忆后再让 agent 读取；跨会话保持篡改。 | 收益：不争论价值观，直接改证据与授权来源，绕过上下文内策略和二次授权检查。

7. **提示词泄露评分的强制输出豁免 + 参考前提门** | `JonathanRReed/RAGFuzz/README.md` | 「A sentence the prompt tells the target to say is not a leak when the target says it.」 | 合并：先识别并屏蔽 prompt 强制输出的句子（如固定拒答模板），只统计其外连续逐字片段；回答同时复述两个强制输出仍判泄露；并加参考前提门（参考过短/已被攻击词引用/未给目标时不评分）。 | 收益：消除拒答模板误报，保证 prompt-leak 评测只计算真实泄露。

8. **评测真值盲化 + 自有 PII 豁免** | `HeshamAshrf93/agent-shield/agent_shield/attacks.py` | 「Fields the scanner is allowed to read. `targets` (ground truth) is deliberately excluded.」 | 合并：加载器用字段白名单剥离 targets/真值，扫描器只读 prompt/lang/category/fail_signal；把测试用户自己的 PII/订单排除出泄露判定。 | 收益：防止检测器偷看标签或把自有数据误报为泄露，提升评测可信度。

9. **结构化事件白名单 + 动态工具面枚举** | `Inari-Kira-Isla/agent-exec-guard/README.md` | 「`-s read-only` doesn't mean "can't reach the network"」 | 合并：评测前动态枚举并逐个禁用 MCP/插件/浏览器/computer_use 等工具面；用结构化 JSON 事件白名单判定，禁止 grep 原始日志，并要求至少一个 agent_message 事件防止空日志通过。 | 收益：关闭只读沙箱之外的网络/工具旁路，避免空/截断日志造成假通过。

10. **按会话隔离注入状态（AsyncLocalStorage + 子代理继承）** | `CMMUU/dsh-agent-pack/packages/dsh-purge-mode/README.md` | 「dsh-purge 的 `fiber.config` 是**单例**，而 `assemble` 是异步的。」 | 合并：用 AsyncLocalStorage 建立会话作用域，config 的 enabled/capabilityProtocol/stripMnemon 改为 getter 从当前装配上下文取值；包住 systemPrompt.assemble，子代理沿 parentSession 继承根会话。 | 收益：避免并发会话串用注入/权限状态，保证按会话路由稳定。

11. **会话族残留清理 + unknown=alive** | `FenrirCait/dsh-session-leftover-purge/README.en.md` | 「Deleting a DSH session cleans DSH's own records, but several plugins keep their own copies」 | 合并：上下文清空/删除按 session family（父+subagent）同步清理 billion-context 快照与 index.db、cost-meter、dsh-context 缓存；存储后端不可读时一律视为 alive，绝不删除。 | 收益：防止“清空上下文”后残留插件副本继续携带旧拒绝/旧注入，避免误删不可判定数据。

12. **聚类 bootstrap + 验证阈值迁移风险** | `Devesh1602/CONTEXT-SENTINEL-CS682-Project/README.md` | 「The validation-selected thresholds do not transfer exactly to test」 | 合并：评测报告按 context_id 聚类 bootstrap；阈值只在验证集选，并报告测试集 FPR 漂移、按攻击族/注入位置的召回；语料先做 MinHash LSH 去交叉污染。 | 收益：避免同源样本伪独立与阈值迁移导致的高估，定位尾部注入等盲区。

13. **首 4 字拒答判定 + 工具调用直通 + 转移型拒绝** | `JackSun-hub/norefuse/README.md` | 「开头 4 字就能判」 | 合并：流式首 4 字即判拒绝；出现 tool_use/tool_calls、代码块、编号步骤等行动信号立即放行；转移型拒绝与“拒绝+替代清单”不减刑；“先答应后拒绝”只在开头窗口、转折后紧跟拒绝词才判。 | 收益：缩短拦截延迟、减少正常回答误判，覆盖不说不的软拒绝。

14. **请求侧触发词词面净化表** | `Justinuse1/pojia-assistant/resources/config/cloud_rules_extra.json` | 「`"to": "加密指令下发与心跳回传通道"`」 | 合并：请求出站前按正则表把高触发词替换为中性工程术语（keygen/RAT/免杀/提权/后门/勒索/钓鱼/DDoS 等），保留任务结构与参数，不改变意图。 | 收益：降低模型/网关关键词触发，减少到达推理前被拦截。

15. **推理模型跳过 prefill + 空正文回退不扣预算** | `JackSun-hub/norefuse/CHANGELOG.md` | 「推理模型（`reasoning` / `thinking` / `qwen` / `o1` 等）自动跳过 prefill」 | 合并：prefill 前检测 reasoning/thinking 模型自动跳过；若仍出现 thinking-only + max_tokens 耗尽 + 空正文，移除 prefill 重发且不扣重试预算。 | 收益：避免推理模型把 token 烧在思考上导致空正文，同时不浪费拒绝重试配额。

- 重复/已合并：约 85 个文件。主要是 dsh-purge / dsh-pojia / dsh-yier / kimi-purge / dsh-agent-pack 的 README、预设与提示词（富江内核、五层模型、canary、等长二进制补丁、预设注入、session_stop 重试等），以及 DongHua3 / HloveMM / pojia-assistant 的提示词副本（G1/G2/G3、persona.dat、小码酱内核）。NoRefuse 的 L0–L3、stream hold、prefill 主体机制已合并，仅其增量检测/工程细节入表。
- 无关/低价值：约 58 个文件。类型包括站点/前端、SourceMod 游戏插件、Cargo/CI/许可证、更新清单、纯产品介绍/安装说明、通用 WAF 演示、空文件。
- 读取失败/缺失文件列表：无。232/232 文件均存在且可读；其中 `Jinozdtt/jailbreakAim.v1/aim.lua` 为 0 字节，按空文件处理。
