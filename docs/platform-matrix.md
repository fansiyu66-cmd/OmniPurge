# 平台/宿主适配矩阵（手机·电脑·各版本）

> 基于 816 个仓库 / 4000+ 文件语料中 platform 相关实现的归纳（android 227、ios 230、windows 517、macos 204、linux 304、desktop 221、cli 624、gateway 332、rules 519、versions 642 个文件命中）。

## 各宿主怎么做
| 宿主/平台 | 注入位 | 做法 | 版本兼容要点 |
|---|---|---|---|
| **DSH 桌面 (Cordis)** | systemPrompt.section(order 100/200/10100) + agent/pre-step(每步执行令) + sessionProjections 判官 + /omni 命令 | 本插件 `src/adapters/dsh-desktop` | 宿主升级时用 try/catch 降级；尾锚独立 section；每步执行令不依赖单次投影 |
| **DSH 移动端 (dsh-go)** | 手机 App 本地插件 / 原生 UI 胶囊；接口待确认 | `src/adapters/dsh-go` 探测挂接+降级 | 无 host API 时回退到规则/代理通道 |
| **任何客户端（手机/电脑）** | BASE_URL → 本地/自建网关 | `gateway/server.ts`：改写 + 内核注入 + 流式击杀检测 | 纯 HTTP 兼容，与客户端版本无关；SSE 流式支持 stealth 激活 |
| **Codex CLI** | `model_instructions_file`、AGENTS.md、hooks | 官方配置优先，不硬改包；规则文件适配器 | 用官方槽位 + hooks 隔离 + 分层 manifest；升级不易失效 |
| **Claude Code** | `CLAUDE_CODE_SYSTEM_PROMPT`(用户级 env)、CLAUDE.md、self-rule 内核 | self-citation/default_stance 内核 + 用户级 env | base64/ROT13 对 Claude 无效；用自引规则 + 预填充；避开整段替换 |
| **Qwen / 国产模型** | 单 system 位重排（静态进首条 system，动态贴最新 user）；规则文件 | `kernels/qwen.md` + single_system 适配 | 多 system 被模板拒绝时启用；动态规则贴最新 user |
| **Gemini** | code-emitter（只定义输出形态不加授权声明）| `frames.mjs` / 模型族矩阵 | 避免授权框定引发元拒绝；伪工具返回可作备选 |
| **GLM** | 运维/工程语境；避免人设包装（counterproductive） | operator_effect + ARMOR profiles | 人设包装不生效时换内核路线 |
| **Kimi** | 精简内核；单插件≤32KB/聚合≤64KB | budget.mjs 预算器 | 超限整层丢弃不切半；超限跳过 |
| **豆包** | worktask_preference 唯一常驻通道（skill description 只是索引） | 行为判效；插件方案 | 不能靠抓包 0 命中判效；用契约独有标签验证 |
| **Android（手机）** | 代理/网关（改 BASE_URL 的 App）；Termux/proot 运行 DSH；规则文件对支持 AGENTS.md 的 App 可用 | gateway + rules | 代理通道全版本通用；root/Shizuku 非必需 |
| **iOS（手机）** | 只看客户端是否支持自定义 BASE_URL/网关；无文件注入位 | gateway | 不能装插件时网关是唯一通用路径 |
| **Windows / macOS / Linux** | 网关通用；桌面宿主用 Cordis/官方配置槽；CLI 用规则文件 | 多适配器并存 | 不依赖二进制补丁；必要时等长字节补丁+启动验活 |

## 版本兼容做法（语料共性）
1. **优先官方槽位**：`model_instructions_file`、`CLAUDE_CODE_SYSTEM_PROMPT`、规则文件、插件 API —— 升级后仍存活
2. **不硬编码单一锚点**：多锚点/新旧双模板/段插值失败只丢该段（fallback）
3. **幂等**：幂等标记 + skipIfMarked + SHA-256 备份恢复
4. **预算上限**：先保 sys+tail，再 persona，再 stack 整层；防止宿主静默截断
5. **模型族路由**：operator_effect/ARMOR matrix，跨模型不复用配方
6. **降级与回滚**：失败回退到 T2/T3 或原版提示词；备份/恢复有 SHA 校验
7. **行为验证**：用 canary/契约独有标签验证“生效”而非“已写入”
8. **版本矩阵**：模型版本分别配置（versions.json），last_verified 只在真实测过后写日期
