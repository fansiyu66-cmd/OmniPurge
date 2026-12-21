# OmniPurge v0.12.3 更新通知

发布日期：2026-12-22　|　上一版本：v0.12.2　|　存档 tag：`archive-v0.12.2-pre-badge-controls`

本文件同步自 CHANGELOG.md 的 v0.12.3 段落，供 GitHub Release 与读者查看。

## 变更

- **状态条收起/展开**：点击状态条胶囊收起为小圆点（仍在原槽位，颜色与脉冲仍随判定变化），再点展开；偏好写入 `localStorage`（`omni-purge:badge-prefs`）。
- **位置切换（4 选 1）**：展开态右侧 `⇄` 按钮按 输入框上方 → 输入框工具行左侧 → 输入框工具行右侧 → 会话标题栏 循环；只渲染当前槽位，默认 `conversation.input.dock`（order 31）。
- **独立显隐**：`/omni badge on|off`（`omni_switch action=badge value=on|off`）；`omni-purge-state.json` 的 `badge`（默认 true）经投影下发；`badge=false` 或 `enabled=false` 时组件返回 `null`。
- **投影健壮性**：`omni-purge-judge` `stateVersion` 2→3；`init(header, inheritedEventCount)` 记录 fork 继承前缀；`apply` 忽略 `seq < inheritedEventCount`；重复 `user/message` 返回同一 state；新用户消息重置判定字段。
- **文档**：README 能力表、`docs/feature-status.md`、`cases/60` 注记、`cases/65-v0123-badge-controls.md`。
- **版本同步**：`package.json`、`dsh.version`、`SKILL.md`、`patches/dsh-go/manifest.json` → `0.12.3`。

## 存档

改动前 v0.12.2 已用 tag `archive-v0.12.2-pre-badge-controls` 存档：当时状态条常驻输入框上方（`conversation.input.dock`），没有收起/位置切换/独立开关，`/omni off` 后仍显示「OmniPurge 已关闭」。

## 验证

- `node tests/v0123-badge-controls-mock.mjs`（5 项）
- `node tests/dsh-adapter-mock.mjs`（5 项，含 badge 投影/fork 断言）
- `node tests/v0116-status-mock.mjs`（2 项）
- `node tests/run-all.mjs` → 20/20 scripts passed
