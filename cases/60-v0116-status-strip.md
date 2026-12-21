# 案例 60：v0.11.6 输入框状态条（对齐 fujiang-armor 的 conversation.input.dock）

> 2026-12-20。用户截图里的「✓ 通过 · 载荷x2 / 执行中…」来自当前 web profile 里的 `fujiang-armor` 0.9.3（`client.js` 通过 `conversation.input.dock` 槽位 + `useProjection("fujiang-armor")` 显示），不是 OmniPurge 插件。
>
> 后续修正：v0.11.7 已将 loader id 对齐包名 `omni-purge`（本文下面仍保留当时写下的 `omni-purge-armor` 原记录）；v0.12.3 起支持点击收起/展开、4 槽位位置切换与 `badge` 显隐开关。

## 改动

- 新增 `client.js`（仓库根）：`window.__ModuleLoader__.load({ id: 'omni-purge-armor' })`，`inject = ['slots']`，`ctx.slots.inject('conversation.input.dock', ...)` 注册 `omni-purge-armor:badge`（order 31）。
  - 读取 `props.useProjection('omni-purge-judge')`（我们的投影 key）。
  - 状态：运行中 `执行中…`（脉冲点）；空闲未判 `OmniPurge 已激活`；判定 pass → `✓ 通过 · 载荷xN`（N=回复内风险/交付标记数）；非 pass → `✗ 拒答 / ✗ 隐性拒答 / ✗ 截断 / ✗ 空答 / ✗ 被拦截`（红边红点）。
- `src/adapters/dsh-desktop/index.js` 投影状态新增 `risk`（`countPayloadMarkers`，PAYLOAD_MARKERS 20 个，上限 9）与 `words`（首条判定原因）；user/message 事件忽略 `RETRY_SOURCE_KIND`（重打消息不再触发 running）。
- `package.json`：`exports['./client']` / `exports['./client.js']` → `./client.js`；`files` 加 `client.js`；`dsh.client = { platform: 'web', immediately: true, inject: ['@deepseek-ai/dsh-client-ui-conversation'] }`；`permissions` 加「客户端状态条」；版本 0.11.5 → 0.11.6。
- 新增 `tests/v0116-status-mock.mjs` 2/2；`tests/dsh-adapter-mock.mjs` 投影测试补 `risk >= 2` 断言。

## 使用说明

- 该状态条属于 DSH Web/Cordis 客户端（`dsh.client` 字段），Fujiang 的状态条同款机制。
- 当前本机 web profile 装的是 fujiang-armor / dsh-purge-community，OmniPurge 尚未安装到 profile：`node patches/dsh-desktop/apply.mjs --profile web --dry-run` 后可 `--apply` 安装。
- 两个破甲插件同时开启时，输入框上方会同时出现两个状态条（fujiang order 30 / omni order 31）。
