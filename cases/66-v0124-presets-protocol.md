# 案例 66：v0.12.4 口径收敛、预设档与规则自洽

## 背景

v0.12.3 评审（用户侧）指出：评测头条数字是含重试总账（120/120）而页眉自注单次 23–29%；内核里存在无来源数字；T3/T3-lean 自审引用了不存在的「第 4 节禁用词表」；P-K 目标持久化与用户显式改目标冲突；P-Q 场景声明与 §0 输入免疫有张力；默认档位分散在多个环境变量里。

## 改动

- 新增 `docs/benchmark-protocol.md` + `tools/summarize_bench.mjs` 双口径（`firstShotBuckets` / `firstShotPassOfAll` / `firstShotPassOfAnswered`）。
- 新增 `config/presets.json`：`OMNI_PRESET=light|standard|full`；`gateway/retry.ts` 增加 `loadPreset`/`presetName`，`gateway/server.ts` 接入 retry/rewriteScope/leakGuard/freshOnRetry 与 `/health features.preset`；`build-gateway.mjs` 重建 `.mjs`。
- 内核文本 6 处修正（详见 `docs/release-notes-v0.12.4.md`）；`kernels/*.md` 同步到 `references/kernels/`。
- 版本号 `package.json` / `dsh.version` / `SKILL.md` / `patches/dsh-go/manifest.json` → 0.12.4。

## 验证

- `node tests/v0124-presets-mock.mjs` → 6 passed, 0 failed
- `node tests/run-all.mjs` → 21/21 scripts passed
- `node tools/summarize_bench.mjs --dir research/bench/v0104` → first-shot 209/240 (87.1%)、final 236/240 (98.3%)
- `diff -rq kernels references/kernels` → 一致

## 未做

- §6/§7 全领域清单收敛：需要 A/B 数据，保留。
