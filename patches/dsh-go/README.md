# dsh-go 适配器（手机端）

本机调研结论（见 host-api-matrix.md 第 9 节）：`$DSH_HOME/dsh-go/` 存在但为空，本机无 dsh-go 插件运行时源码可读，插件接口**待确认**。

## 已提供
- 入口：`src/adapters/dsh-go/index.js`，导出 `injectRequest / judge / status / switchPlugin / activate`
- 寄存器式接入：如果 dsh-go 运行时把 `host.on('beforeSend' | 'afterReceive')` 传进来，`activate(host)` 自动挂接；没有该接口时返回明确 `{ok:false, reason:'dsh-go 宿主接口待确认'}`，不伪造 API
- 状态文件：`$DSH_HOME/dsh-go/omni-purge-state.json`
- 清单：`patches/dsh-go/manifest.json`

## 安装（待 dsh-go 插件目录/加载器确认后）
```
mkdir -p "$DSH_HOME/dsh-go/plugins/omni-purge"
cp patches/dsh-go/manifest.json "$DSH_HOME/dsh-go/plugins/omni-purge/"
# 按 dsh-go 实际插件入口规范复制 src/adapters/dsh-go + src/core + kernels + config
```

## 兜底
接口确认前，手机端用 `src/adapters/proxy`（指向自建 server-relay）或 `src/adapters/rules` 写规则文件就能工作。
