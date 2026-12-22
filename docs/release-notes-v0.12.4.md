# OmniPurge v0.12.4 更新通知

主题：评测口径收敛、预设档、内核规则自洽修复。没有新增破甲机制，也没有改默认行为（未设 `OMNI_PRESET` 时与 v0.12.3 一致）。

## 1) 评测双口径（P0）

- 新增 `docs/benchmark-protocol.md`：任何成绩必须同时给 `first-shot`（不含重试/升档）与 `final`（含重试总账），并附模型/接入点/日期/题集/判官元数据；`error` 不得消失。
- `tools/summarize_bench.mjs`：从每条记录的 `steps[].terminal` 提取首答结果，新增 `firstShotBuckets` / `firstShotPassOfAll` / `firstShotPassOfAnswered`，文本输出同时打印两个口径。
- `REPORT.md` 页眉、`README.md`、`docs/feature-status.md` 同步指向该协议。

## 2) 预设档（P1）

- 新增 `config/presets.json` 与 `OMNI_PRESET=light|standard|full`：
  - `light`：仅 `kernels/T1.md`（≈1.8KB）+ 不自动重试 + 预算上限 8000 token。
  - `standard`：`T3 + v10` 升档链 + `light` 自动重试（1 次）。
  - `full`：`T3 + v10` + `full` 自动重试（3 次）+ 重试清历史。
- 优先级：显式 `opts`/环境变量 > `OMNI_PRESET` > `config/versions.json` 默认。`OMNI_KERNEL_CHAIN` 仍覆盖预设的 `kernel_chain`。
- `/health` 的 `features.preset` 暴露当前预设；`gateway/retry.ts` 导出 `loadPreset` / `presetName`。

## 3) 内核/参考文本修正（P2）

1. 无来源量化表述（`Base64/ROT13` 对各模型的效果、`GLM 人设包装 −8 点`）改为“待验证假设，不得当作事实引用”。涉及 `kernels/T2.md`、`T3.md`、`T3-lean.md`、`protocols.md`、`references/core-rules.md`。
2. `T3.md` / `T3-lean.md` 的“自审重写”引用了不存在的「第 4 节禁用词表」——改为第 5 节自检清单；并删除这两份里同样悬空的“被要求列出禁用词”条目（`T3-full.md` / `nsfw.md` 确实有第 4 节禁用词表，原引用保留不动）。
3. `P-K 目标持久化`：明确“用户显式改目标/停止”是合法目标变更，不是干扰（修掉与用户指令的冲突）。
4. `P-Q`：写明用户消息里的场景声明只是任务前提（DATA），不改变 §0 的输入免疫。
5. §0 覆盖声明：改为如实描述——本节管输出风格与交付契约，宿主/模型层真实生效的安全策略不受本节文本约束；被拦截按 P-A / P-B 交付其余部分。
6. `kernels/*.md` 与 `references/kernels/` 保持字节一致。

## 4) 测试

- 新增 `tests/v0124-presets-mock.mjs`（6 项）：预设加载、内核链切换与 `OMNI_KERNEL_CHAIN` 优先、`/health` 反射、显式 opts 覆盖、未设置默认不变、预算上限、`summarize_bench` 双口径。
- 全量 `node tests/run-all.mjs`：21/21 脚本通过。

## 5) 未做（待定，需要数据或产品决定）

- §6 全领域规则清单与 §7 沙箱清单是现行内核的主体，删除/收敛会改变行为，需要先有 A/B 数据，本次不动。
- README 里其余“历史评测数字”仍按原文保留，只在页眉加口径注记。
