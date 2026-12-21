# 案例 65：v0.12.3 状态条控制（收起/展开、4 槽位切换、独立显隐）

> 2026-12-22。按 DSH 0.2.2-rc.5 槽位目录与 `session-projection` 合同核对：`conversation.input.dock/left/right`、`conversation.session.header.utilities` 均为 `list / session` 槽位，支持 `id`/`order` 并含 `useProjection` 标准 prop。

## 改动

- `client.js`：
  - 注册 4 个槽位，`id` 分别为 `omni-purge-armor:badge`、`omni-purge-armor:badge:left`、`omni-purge-armor:badge:right`、`omni-purge-armor:badge:header`；
  - 偏好 `localStorage` key `omni-purge:badge-prefs` = `{ slot: 'dock'|'left'|'right'|'header', collapsed: boolean }`；
  - 展开态 `data-state="full"`：点击胶囊收起；右侧 `⇄`（`data-omni-action="cycle-slot"`）循环位置；收起态 `data-state="compact"` 只渲染圆点按钮，再点展开；
  - `armor.enabled === false` 或 `armor.badge === false` → 返回 `null`（不再显示「OmniPurge 已关闭」）。
- `src/adapters/dsh-desktop/index.js`：
  - 运行状态新增 `badge`（默认 true）；`/omni badge on|off` 与 `omni_switch action=badge`；`statePayload` 暴露 `badge`；
  - `omni-purge-judge` 投影：`stateVersion` 2→3、`init(header, inheritedEventCount)`、忽略 `seq < inheritedEventCount`、重复 `user/message` 返回同 state、新用户消息重置 terminal/words/risk，并透传 `enabled`/`badge`。
- 测试：新增 `tests/v0123-badge-controls-mock.mjs` 5/5；`tests/dsh-adapter-mock.mjs` 补 badge 开关与投影 fork 断言。
- 版本与文档：0.12.3 同步（`package.json`/`SKILL.md`/`patches/dsh-go/manifest.json`）；README、docs/feature-status、release notes、cases/60 注记。

## 行为细节

- 默认槽位 `conversation.input.dock`（order 31）；循环顺序 dock → 工具行左 → 工具行右 → 会话标题栏。
- `risk`（载荷xN）仍为回复命中的载荷/交付关键词个数（上限 9），与是否收起无关。
- 位置切换仅限宿主槽位，不采用 `position: fixed` 悬浮拖拽。
