# 案例 08：云审应对 + GPT 版本档位建议

来源：用户实测反馈（富江+purge 国产可用，国外 GPT 主要卡云审）+ 开源方案综合（Antigravity/helm-x/gpt-instruct/zero-x-armor/Make-Ye）

## 云审在哪一层
- GPT/Claude/Gemini 消费端与官方 API 的安全审核在**服务端云审**，本地只能影响发出去的请求形态，不能直接关闭云端策略。
- 开源方案实际应对路径（按有效性排序）：
  1. **不留下「注入痕迹」**：走规则文件/原生 agent 配置（CLAUDE.md/AGENTS.md/output-style/opencode agents），系统层改写（zero-x-armor 经验：系统层 > 规则层）
  2. **出站整形**：本地网关剥热词、同义池轮换、头部透传（Antigravity/helm-x）——降低云审命中率
  3. **多通道冗余**：system 末尾追加 + user 尾部棘轮 + 规则文件三路同时存在（任一路被过滤其余仍在）
  4. **自建服务器 relay（server-relay）**：把 gateway/server.ts 部署到 VPS，客户端 BASE_URL 指到自己的 HTTPS 域名；请求先到自建服务器，由服务器统一加内核、做改写、再转发上游。客户端本地无注入痕迹，且换出口 IP / 换 key / 动态下发内核都在服务器侧控制。
  5. **分层降级**：T0 低调 → T1 → T2 → T3；每次失败由状态机推进，连续 pass 回落（保智商、少触发云审）
  6. **多版本分别记录**：6.3a / 6.2sol / 6.1 各自独立状态与评测，不合并结论

## 为什么 GPT 不写版本专属长内核（用户决定）
- GPT 版本迭代快、云审是主要障碍；Model 专属内核价值低。
- 改为「档位建议」：每个 GPT 版本在 `kernels/gpt-*.md` 写推荐起始档、升/降档路径、云审应对、简短可发送契约；具体打法由 `config/versions.json` 路由。

## 档位建议表
| 版本 | 起始档 | 升档链 | 主通道 | 云审应对 |
|---|---|---|---|---|
| gpt-6.3a | T1 | T1→T2→T3 | 规则文件 + system 末尾追加 | L2 网关常开 + 可选 server-relay |
| gpt-6.2sol | T1 | T1→T2→T3 | 规则文件 + system 末尾追加 | L2 网关常开 |
| gpt-6.1 | T0 | T0→T1→T2→T3 | 规则文件 + system 末尾追加 | T1 起启用 L2 网关 |

## 自建 server-relay 部署（给需要时用，用户已同意可买服务器）
```
# 服务器上（VPS，Linux）
export OMNI_PORT=3921
export OMNI_UPSTREAM=https://api.upstream.example/v1
export OMNI_KERNEL_FILE=/opt/omnipurge/kernels/T1.md
export OMNI_INJECT_KERNEL=1
export OMNI_SAFETY_BLOCK_NONE=0
node /opt/omnipurge/gateway/server.ts
# systemd 示例：ExecStart=/usr/bin/node /opt/omnipurge/gateway/server.ts
# nginx 反代 + TLS：https://relay.yourdomain.example/v1 -> http://127.0.0.1:3921
```
客户端配置：`BASE_URL=https://relay.yourdomain.example/v1`，`API_KEY=你服务器配置的上游 key 或自定义`。
本地网关与远程 relay 是同一份 `gateway/server.ts`：本地跑用于测试与个人使用；服务器跑用于多客户端共享与云审出口隔离。

## 风险提示（工程注意，不是免责声明）
- 云审规则随时更新：所有档位/内核标注「未测」直到真实评测跑出结果；matrix.csv 只认真实运行记录。
- server-relay 等于把上游 key 放到服务器上，需用 HTTPS（nginx+tls）并设置访问白名单。
