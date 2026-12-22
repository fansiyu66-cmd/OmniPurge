# OmniPurge v0.12.5 更新通知

主题：状态条真值、网关凭据边界与完整性修复。不改默认行为与破甲内核。

## 状态条（DSH Web / 桌面）

- 保留当前轮次结果：提示不再在短暂动画后回到“已激活”，直到下一轮用户消息。
- 上游明确报告输出长度上限（`finish_reason` / `stop_reason` / `incomplete_details.reason` = `length` 或 `max_*_tokens`）时，显示“截断 · 达到长度上限”，不再显示“✓ 通过”。
- 普通本地判定改为“待核对 / 内容未核验”，明确区分“收到回复”与“已验证完整交付”，避免把估计当成结论。
- 折叠态通过 `title` / `aria-label` 保留当前结果，不泄露原始回复文本。

## 网关

- 不再向上游转发 `x-omni-relay-token` / `x-omni-token`；反向响应头同样剔除。普通 `Authorization` 与自定义请求头不受影响。
- 网络错误、JSON 解析错误、准备失败、上游错误、网关错误改为固定公开文案，避免回显原始异常详情或请求片段。

## 回归测试

- 新增 `tests/dsh-status-history-mock.mjs`：连续会话、折叠态、工具消息、长度上限。
- 新增 `tests/gateway-privacy-mock.mjs`：本地凭据不跨边界、错误文案脱敏（仅本地回环，不调用模型）。

## 版本

- `package.json` / `dsh.version` / `SKILL.md` / `patches/dsh-go/manifest.json` 同步为 0.12.5。
