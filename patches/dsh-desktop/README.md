# DSH 桌面 / Web 适配器（Cordis 插件）

- 入口：`src/adapters/dsh-desktop/index.js`（真实 DSH 0.2.2-rc.1 API：systemPrompt.section / agent/pre-step / tools.register / commands.register / sessionProjections.register）
- bundle patch：`patches/dsh-desktop/cordis.patch.yml`（由根 `package.json` 的 `dsh.bundle.patch` 指向）
- 安装：`node patches/dsh-desktop/apply.mjs --profile web --dry-run` 先看计划，再加 `--apply` 执行
- 回滚：`bash tools/rollback.sh`
- 交互：`/omni on|off|mode user|legacy|both|tier T0..T3|reset|status`；模型工具 `omni_profile` / `omni_switch`

## 运行逻辑
1. `agent/pre-step`：内核按档位注入（user 消息 + system-reminder 外壳 + source 幂等标记；legacy 模式走 ctx.systemPrompt.section Order 100/200 双层）。
2. `sessionProjections`：每条 assistant 消息由 `core/evaluator` 六终态分类，`core/state-machine` 推进档位（T0-T3 / S0-S6 / 重试上限 6），拒答置位 reanchorPending。
3. 状态文件：`$DSH_HOME/omni-purge-state.json`。
