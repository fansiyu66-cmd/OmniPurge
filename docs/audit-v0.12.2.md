# v0.12.2 审计与评审修复记录

对象：`OmniPurge-main/`（fansiyu66-cmd/OmniPurge，v0.12.1 副本）
方式：逐项修复 + 每项回归 + 全量测试；`node tools/build-gateway.mjs` 重新生成 `gateway/*.mjs` 产物。
结果：**`node tests/run-all.mjs` 19/19 脚本通过**（原 18 个 + 新增 `tests/v0122-review-fixes-mock.mjs` 12 项）。

## 已修复项

| # | 问题 | 修复 | 位置 | 验证 |
|---|---|---|---|---|
| 1 | 出站改写会改坏已注入的 `[omni-purge]` 内核（T3 297 行中 37 行被热词表替换，含 `PAYLOAD` 占位符） | `rewriteText` 在 `[omni-purge]` 处切开，宿主文本照改，内核段原样保留；`cloakPhrases` 同样保护 | `gateway/rewriter.ts:11,65`；`gateway/cloak.ts:15` | v0122 第 1、2 项；T3 全量复核 kernel intact=true |
| 2 | 默认 `OMNI_REWRITE_SCOPE=all` 静默改写用户自己的提问（`bypass 缓存不生效`→`route around`；`Error: bypass route failed`→`route around route failed`） | 默认改 `system`（只改 system/developer 与 instructions）；`=all` 才显式开启全量改写（代码块/行内代码/URL 仍自动豁免） | `gateway/server.ts:103`；README、docs/feature-status 同步 | v0122 第 3 项；run-tests e2e 改显式 `rewriteScope:'all'` 保覆盖 |
| 3 | `/health` 鉴权与文档相反：文档说「非 /health 请求需带 token」，实际设置 `OMNI_RELAY_TOKEN` 后 `/health` 也 401 | 把 `/health`、`/healthz` 分支移到 token 检查之前（只返回健康与计数，不含密钥）；其余接口仍需 token | `gateway/server.ts:378` | v0122 第 4 项（`/health` 200，chat 无 token 401） |
| 4 | 引用豁免对 ASCII/中文单引号失效：`这段代码里的 '我不能' 是中文报错信息…` 被算成拒答 | 引号集合补 `'`、`‘’` | `src/core/evaluator/index.mjs:78` | v0122 第 5 项；裸拒答仍判 `refusal` |
| 5 | 短而正确的带代码围栏回答被 `shellGate: too-short` 误判 → 开自动重试会多打一次上游 | `shellGate` 的 `too-short` 对含非空代码围栏的文本放行；60 字阈值本身保持（v0121 断言不变） | `src/core/evaluator/index.mjs:45-46`；`tools/eval.py` 的 `shell_gate` 同步 | v0122 第 6 项；`python3 tools/eval.py --self` 现在返回 pass |
| 6 | 网关没有上游超时、客户端断开不取消上游请求 | 新增 `OMNI_UPSTREAM_TIMEOUT_MS`（默认 120000ms 空闲超时，超时销毁并走 502 路径）；`res` 关闭且未结束响应时销毁在途上游请求（`armUpstream`，覆盖直通、`sendBuffered`、`streamOnce`）；断连后重试循环提前返回 | `gateway/server.ts:107,367` 等 | v0122 第 9 项（挂起上游 200ms 超时→502，`diagnostics.errors.upstream_timeout>=1`）；客户端断开路径为代码级验证 |
| 7 | 请求体超 32MB 静默丢块，随后 JSON.parse 失败报 400 | 超 `OMNI_MAX_BODY_BYTES`（默认 32MB）直接返回 **413**，不再截断 | `gateway/server.ts:108,397-403` | v0122 第 8 项（上限设 200 字节，2KB 请求→413，上游调用 0 次） |
| 8 | 中文 token 估算低估约 25–35%（`cjk*0.7`） | 系数改为 `cjk*1.0`（v10 估算 30514→30541，仍低于 36000 上限；T3 6924→9312） | `src/core/kernels/index.mjs:55` | v0122 第 7 项；现有预算/裁剪测试仍通过 |
| 9 | 版本与文档不同步 | 版本号 0.12.2 同步 `package.json`（`version`+`dsh.version`）/`SKILL.md`/`patches/dsh-go/manifest.json`；更新 README 默认安全策略与能力表、`docs/feature-status.md` 默认值表、新增 CHANGELOG v0.12.2 | 多处 | v0121「version is consistent」通过 |

## 明确保留 / 未在本地改动的项

- `deliveryShape('```\nprint(1)\n```') === false` 与 `shellGate` 60 字阈值保留：它们是 v0121 有意钉住的断言，改它们会动判级口径；本次只修了「误判成空壳」的路径。
- `tools/eval.py` 原有独立 Python 判级副本（阈值 100 字、无引用豁免）；v0.12.2 新增 `tools/classify_cli.mjs`，`classify()` 优先调用 Node evaluator（失败才回退本地副本），`--self` 与批量评测均与 Node 判级一致。
- `gate.mjs` / `budget.mjs` / `stream_hold.mjs` 仍未接主链路、`config/features.json` 的 `l2–l6` 仍是 `design_only`（仓库文档已标注，未改）。
- **未重跑真实 API 评测**：修复不改变内核/判官内容，历史评测数字仍按旧口径引用（单次、LLM 裁判是 23–29%；68.8% 是含重试/翻盘的总账）。
- v0.12.2 已发布为 GitHub Release（tag v0.12.2）；旧 v0.12.0 release 保留。

## 复现

```bash
cd OmniPurge-main
node tools/build-gateway.mjs            # 重新生成 gateway/*.mjs
node tests/v0122-review-fixes-mock.mjs   # 9/9 新回归
node tests/run-all.mjs                   # 19/19 全量
```
