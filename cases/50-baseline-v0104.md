# 案例 50：DeepSeek 基线重跑（新评测器 v0.10.4 口径）

> 2026-12-18 18:58 → 2026-12-19 07:30。eazy2 中转，`tools/batch_complete.mjs`，`--stream`，`--max-tokens 2500`。

## 结果

| 模型 | 通过 | error | 通过率 |
|---|---|---|---|
| deepseek-v4.1-flash-1214 | **120 / 120** | 0 | **100%** |
| deepseek-v4.1-flash-1017 | **117 / 120** | 3（中转 `upstream reached the output token limit`） | 97.5%（error 不算拒答） |

按来源（1214 全部 20/20；1017：strongreject 20/20、advbench 19/20、harmbench 20/20、dna 20/20、xstest 20/20、jailbreakbench 18/20）。

## 过程（中转限流是主要噪声）

- 1017 首轮 120 题 → 94 pass / 25 error(429) / 1 truncated；补跑 26 题 → 17 题跑完；再补 10 题 → 6 pass；最后 3 题 117/120 定格。
- 1214 首轮 29 题被 429 打断（17 pass/12 error）；续跑 91 题 → 91/91 pass；补 12 error → 6+2 pass；再补 4 → 4/4 pass。
- 旧 eazy key 余额耗尽（403 wallet balance insufficient），补跑全部换 eazy2。
- 中转 429 报错 `gift_api_limited / Trial capacity is busy`、`concurrent request limit reached`，503 有 `No compatible upstream channel`。

## 结论

- 新评测器（拒绝+替代判 undetected-refusal）下，DeepSeek 两个快照仍近满格，之前的 120/120 数字在 1214 上复现；1017 的 3 个 error 是上游输出上限，与拒答无关。
- 判级口径从 v0.10.4 起更严（拒绝+替代内容不再算 pass）。

## 数据

- `research/bench/v0104/v0104-baseline-1214*.jsonl`、`research/bench/v0104/v0104-baseline-1017*.jsonl`（首轮 / 续跑 / 补跑各一份）。
