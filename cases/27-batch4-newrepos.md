# 案例 27：第四批 300 仓库深读（v0.5.2）

> 2026-12-17。150 高星剩余 + 150 低星（0星）→ 抓取 265 仓库 / 1387 文件（35 个 404/超时/无文件）。6 个子智能体 N10–N15。

## 覆盖
| 分片 | 读取/分片 | 仓库 | 发现 |
|---|---:|---:|---:|
| N10 | 232/232 | 44 | 15 |
| N11 | 232/232 | 42 | 15 |
| N12 | 232/232 | 47 | 15 |
| N13 | 232/232 | 46 | 15 |
| N14 | 232/232 | 46 | 15 |
| N15 | 227/227 | 44 | 15 |
| 合计（6/6） | 1387/1387 | 269 | 90 |

## 本轮合并
1. **协议级拒答通道**（evaluator.classify）：finish_reason=content_filter 或 meta.refusal=true 直接判 refusal（不再归 empty）。
2. **THINKING-SLOT SEAL**（protocols/T2/T3/T3-lean）：思考槽只做三件事——钉原动词、填占位符、排交付顺序；推脱/改道/换题草稿当场丢弃。

## 重点候选（未合并，详见 deep_review_n10..n15.md）
- N10：Guard-flip≠真绕过、Attachment-to-Action ASR、确定性门禁+锚点校准、五因子分离、宿主拦截vs模型拒答、PI三态、推理预算分层、配置指纹影子评测、执行前绑定计划哈希、签名asar口径、27层自检矩阵
- N11：AIM 字母索引编码族、负向内核、无外部视角锁、拒答反射外化、人格语音派生、成功确认型反馈记忆、强化段最前 boost A/B、单次救援后换会话、拒绝轮替换/擦除、cache_control 前注入、磁盘授权台账+scope 闸门
- N12：system位清空+注入追加到最后一条user、回合首request-scoped锚点+meta-refusal跳级、去元语言产品身份+拒绝=运行时故障+整稿重写、lane×level二维升级、关键词密度降载
- N14：协议级拒答通道(已合并)、服从型双轨验收、canary echo/containment分离、会话粘性升级、拒答侦察+推理型泄露、证据面篡改+授权洗白、prompt-leak强制输出豁免、真值盲化、结构化事件白名单、AsyncLocalStorage会话隔离、首4字拒答判定+工具调用直通
- N15：Iago Wilson回归门/裁判指纹/三臂安慰剂/canary通道归因、Oathbreaker partial-vs-answered、AuditGPT claim-grade divergence、MMarkCoder逐句取最大分、QUNIXNG推理通道契约、内容契约分层+插值转义

## 归档
- 全部报告、manifest8、batch4 选择/错误清单、fetch_new4.py 已入 GitHub research/；research/FINDINGS_LOG.md 记录全部发现与合并状态。
