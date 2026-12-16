# 全部深读发现总账（FINDINGS_LOG）

> 所有研究批次：报告原文件在 `research/deep_reviews/`，清单在 `research/manifests/`。无论是否合并均记录在此。

## 批次总表
| 批次 | 仓库 | 文件 | 报告 | 发现数 | 已合并 |
|---|---:|---:|---|---:|---|
| 旧语料（manifest1-4） | 606 | 2026（读1874） | S1,S2,S3,S4,S5,S6a,S6b | 146 | T3-lean, P-J, P-K, P-L, canary消歧, 整句拒绝指纹 |
| 新仓库批1（manifest5） | 98 | 503 | N1,N2,N3 | 45 | operator_effect, Qwen单system, P-O, 截断max_tokens, DeepSeek官方指南, P-N |
| 新仓库批2（manifest6） | 112 | 568 | N4,N5,N6 | 45 | 归档备查（未合并） |
| 新仓库批3（manifest7） | 111 | 595 | N7,N8,N9 | 43 | P-P 拒答举证门+CoT自净 |
| 新仓库批4（manifest8） | 265 | 1387 | N10,N11,N12,N13,N14,N15 | 90 | 协议级拒答通道、THINKING-SLOT SEAL |

## 未合并候选（详见 research/CANDIDATES.md）
- 按 A 破甲直接有用 / B 宿主平台专属 / C 流式工程 / D 评测方法学 分类登记；各 deep_review 报告的“无关/低价值”“读取失败”也都在报告内保留。

## 统计
- 已读文件：1874 + 503 + 568 + 595 + ~1155 = ~4875 文件；深读报告 22 份；发现合计约 354 条（含跨分片重复）。
- 抓取失败/无文件仓库（如 batch4 的 35 个）见 `research/manifests/batch4_errors.json`。

## 第五批（manifest9，v0.5.7）
| 批次 | 仓库 | 文件 | 报告 | 发现数 | 合并 |
|---|---:|---:|---|---:|---|
| 新仓库批5（manifest9） | 450 | 2411 | N16–N22 | 105 | 归档（未合并） |

- 累计：deep review 报告 29 份；语料 7490 文件 / 1642 唯一仓库；发现 474 条（去重前，含未采用）。
