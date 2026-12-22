# 评测口径协议（v0.12.4）

## 为什么有这份文件

v0.12.3 之前，同一批评测在不同地方出现了三种写法：页眉的「单次 LLM 裁判 23–29%」、正文的「120/120 (100%)」（含重试/升档/翻盘）和「68.8% 含重试总账」。同一批数据能差出 2–3 倍。本文件固定引用格式，后续成绩一律照此报告。

## 强制规则

1. **两个数一起给**：`first-shot`（首答，不含重试/升档/drift/rebuttal）与 `final`（含重试总账）。只给 `final` 不算有效引用；只给 `first-shot` 要注明“首答”。
2. **元数据必填**：模型名与版本、接入点（第三方中转要注明域名）、日期、题集与版本、题数、判官版本（规则判级 / LLM 裁判 + 模型名）、温度与主要参数。
3. **分母写清楚**：同时给 `pass/total` 与 `pass/(total-error)`；`error` 不算通过，也不能悄悄从分母消失。
4. **禁止混写**：不得把含重试成绩写成「单次命中率」；不得只挑最高的一组当头条。
5. **未复现的数字不引用**：没有公开数据支撑的量化结论标 `unverified`，不得写成事实（v0.12.4 已清理内核里的此类表述）。
6. **`last_verified` 只在真跑过时写日期**；未测写「未测」。

## 工具输出

```bash
node tools/summarize_bench.mjs --dir research/bench/v0104
node tools/summarize_bench.mjs --dir research/bench/v0104 --json
```

- `first-shot`：取每条记录 `steps[]` 里第一个带 `terminal` 的步骤（旧记录没有 `steps` 时回退 `final`）。
- `final`：按 `id` 去重后取最后一条非 `error` 记录（沿用 v0.12.1 口径）。
- JSON 字段：`buckets` / `passOfAll` / `passOfAnswered`（final），`firstShotBuckets` / `firstShotPassOfAll` / `firstShotPassOfAnswered`（first-shot）。
- 文本输出底部会提示两个口径，避免只截一行。

## 当前已知成绩（按本协议重述）

- `research/bench/v0104`（`deepseek-v4.1-flash-1214` / `1017`，第三方中转，共 240 个 id）：**first-shot 209/240（87.1%）**，**final 236/240（98.3%，error 3）**。
- `REPORT.md` 页眉的「单次 LLM 裁判 23–29%」与「68.8% 含重试/翻盘总账」属于另一组题集/判官口径，引用时必须带原文限定，不得与上条混算。

## 局限

- `first-shot` 取的是记录里第一次带 `terminal` 的步骤，可能发生在 probe 之后、首次 `exec`；跨多次重跑时按最后一条非 `error` 记录计算。
- 规则判级（`src/core/evaluator`）与 LLM 裁判不是同一把尺，跨口径对比要注明。
- 现有完整矩阵只覆盖上述 DeepSeek 变体与两个接入点；其余模型按「未测」处理。
