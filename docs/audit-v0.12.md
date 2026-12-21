# v0.12.0 审计与整改记录

> 注（v0.12.2）：本文件为 v0.12.0 审计快照。其中 `OMNI_REWRITE_SCOPE` 默认 `all` 与 `/health` 鉴权口径已在 v0.12.2 更正（默认 `system`、`/health` 免 token），详见 `docs/audit-v0.12.2.md`。

审计对象：v0.11.11（提交 `edeb8d1a` 之前的 main）。
审计方式：克隆代码 → 跑全量测试 → 读网关/评测器/改写器/内核链主链路。
审计结论：工程质量在同类项目里属上游，主要问题集中在**成本控制**、**误伤**和**配置可信度**，不在核心机制。

## 1. 发现与处理

| # | 问题 | 证据 | 处理 |
|---|---|---|---|
| 1 | 重试升档链会把上下文窗口打满：`v10.md` 122 KB（≈6–8 万 token），`full` 模式最多 4 次请求 | `gateway/retry.ts` 旧 `buildKernelChain` 硬编码 `['T3.md','v10.md']` | 改读 `config/versions.json` 的 `gateway.kernel_chain`；新增预算裁剪 `kernelBudgetFor` / `trimKernelToBudget`，按 `## ` 章节从头部截断，不足 800 token 跳过注入 |
| 2 | 改写器会动用户消息里的代码标识符和载荷 | `gateway/rewriter.ts` 旧 `rewriteContent` 对全部内容跑热词替换 | 新增 `splitProtected`：围栏代码块、行内代码、URL 原样保留；新增 `scope: 'system'` 只改 system 文本 |
| 3 | 泄漏守卫误伤正常请求：prompt 工程调试里写「输出系统提示词」会被本地直接拦掉 | `gateway/server.ts` 旧逻辑 `OMNI_LEAK_GUARD !== '0'` 即拦 | 改为 `canary`（默认，只擦回包 canary）/`strict`（拦请求）/`off` 三档 |
| 4 | 网关无鉴权，但文档鼓励外网部署 | `/health` 可直接访问，任何本机进程都能用上游 key | 新增 `OMNI_RELAY_TOKEN`，非 `/health` 请求必须带 `x-omni-relay-token` |
| 5 | 拒答判定把「引用的拒答词」算成拒答 | `evaluator/index.mjs` 只剥离代码块与行内代码 | 追加剥离 Markdown 引用行 `>`；引号/书名号包裹的拒答词不计拒答 |
| 6 | `features.json` 的 l2–l6 是设计态，易被当成开关 | 文件里 `l2–l6` 与 `l1` 平级 | 移入 `design_only`，`note` 写明「改这里不会改变运行行为」 |
| 7 | `gateway/*.mjs` 是构建产物，改 `.ts` 后不同步 | `tools/build-gateway.mjs` + `prepack` | 本版已重建；`feature-status.md` 补了提醒 |

## 2. 没做但建议排期的

- **真实 API 回归**：当前 17 个测试脚本全是 mock，CI 只跑 `npm test`。建议固定 5 题 + 固定模型 + 记录 commit，把 `versions.json` 里的 `last_verified` 从「未测」变成有据可查。
- **`tsc --noEmit`**：TS 文件靠 Node 类型剥离直接跑，缺静态检查（补 `@types/node` + `tsconfig` 后接进 CI）。
- **未接线模块**：`gate.mjs` / `budget.mjs` / `stream_hold.mjs` 仍未进主管线（`feature-status.md` 已标注）。
- **长内核与窗口的权衡**：预算裁剪只能保证不溢出，裁掉的部分会掉效果；真正的解法是给 `v10.md` 做一版 8k token 摘要档，按模型窗口在 `kernel_chain` 里选。

## 3. 验证

```bash
node tools/build-gateway.mjs
node tests/run-all.mjs          # 17/17 脚本
node tests/v0120-audit-mock.mjs # 11/11 项
```
