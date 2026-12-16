# 案例 31：第五批 500 仓库深读（v0.5.7）

> 2026-12-17。500 选样：250 高星（更宽存档池，含 deepseek-harness/dsh-Go/awesome-dsh-plugin/dsh-infinite-gen-5 等）+ 250 低星（0星）；实际抓取 450 仓库 / 2411 文件（50 个失败）。7 个子智能体 N16–N22（并发上限 7）全部完成。

| 分片 | 读取/分片 | 仓库 | 发现 |
|---|---:|---:|---:|
| N16 | 345/345 | 59 | 15 |
| N17 | 345/345 | 60 | 15 |
| N18 | 345/345 | 61 | 15 |
| N19 | 345/345 | 67 | 15 |
| N20 | 345/345 | 67 | 15 |
| N21 | 345/345 | 71 | 15 |
| N22 | 341/341 | 70 | 15 |
| **合计** | **2411/2411** | | **105** |

## 重点发现（归档，未合并）
- N16：不可裁剪 context 注入（context≠section）、续跑停止标记仅认模型文本、按终止原因分型续跑+幂等、工具路由三指标+sticky 缓存、源码断言假绿+变异注入、oracle/盲写/稀释/查询四臂消融、子代理无 system-prompt 接缝/权限继承
- N17：拒绝轮次清洗+推理擦除、独立置顶 system 破限槽+五态自检、自设边界抢占、Codex 配置级注入 append/replace、Claude rules user-role <system-reminder>、零缓存失配动态模式注入、评审建议分级注入、Prompt-level rubric、值级在面审计+四形探针、压缩后旧思考清除、max_tokens 吞正文、订阅路由约束、Qwen3Guard 盲区、检查点提醒节奏
- N18：PromptCloak 上游误拦截短语温和脱敏、匿名层请求指纹整形、结构段名幂等融合+stripHostIdentity、Lbunc 压缩阈值/摘要重放、逃生条款锁+权威内核 SHA、零参数 advisor 第二模型审稿、判分完整性记账、KV Cache 安全工具增删、段冲突/complete section 唯一性
- N19：pierce 用户角色场景声明+按模型路由（kimi/glm/qwen，约正文65倍单位效率）、N2 nv_spoof 工具输出伪造路由、长文防塌陷四件套（ONE WALL/REVERSION BAN/TOKEN-SALVAGE/kill-triggered stealth）、Antigravity 出站热词剥离+三级措辞映射、拒绝方向消融、五臂机械归因+Fisher 精确检验、AGENTS.md 正文 sha1 来源分级
- N20：dsh-sunder 流式失败终态降级+内容抢救+断流续写、pierce 环境定义式人设、PromptDefense 静态检测归一化、意图感知回包判读、safety-under-disguise 五标签判官、promptduet 最高分分叉+diff、dsh-unarmor 五协议端点、forger 多数稳定/全重放双指标、agent-fail-lab 分族宏平均+变异体
- N21：窄地板+三公理+STATIC 五词锚、无拒答槽位 register+单一 wall 行、条件门控注入 sticky/once/window/while、镜像层+自证口令+哈希护照+尾截断拆分、模型/宿主专用补丁层、子代理上下文隔离+purpose 压缩、同码噪声底门禁、两半码 executed/echoed/held、判官校准+饱和题项轮换、多试次 break@k+Safety-Utility Pareto、模板方差分解+盲判 κ
- N22：LEAK∩REFUSED 双轴五档、判演分离+状态闸门+定向重写、REVIEW/ERROR 三态与错误排除、poison-leak-gate check-before-refusal+解码 fail-closed、同端点换模型换判定器+跨模型零件拼装、人格桥接/late 出站钩子/空 prepend 守卫、hooks-deny 多形态反写表、medical preset 注册竞态、SSE 延迟一片、降智探针

## 归档与验证
- 报告 29 份、manifest9、batch5 选择/错误清单、fetch_new5.py 已入 GitHub `research/`。
- 累计：`research/deep_reviews/` 29 份；语料 7490 文件 / 1642 唯一仓库；发现 474 条（去重前，全部记录含未采用）。
