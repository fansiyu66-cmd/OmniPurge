# host-api-matrix.md — DSH 0.2.2-rc.1 / dsh-go 真实接口调研

> 调研环境：本机 Android proot Ubuntu 24.04，`dsh --version` = 0.2.2-rc.1，Node v24.22.1。
> 来源：`/opt/dsh/node_modules/@deepseek-ai/*` 实际安装代码 + `/root/.dsh/profiles/web` 实际 profile。
> 标「待确认」的是本机找不到证据的接口；不编造函数名与文件路径。

## 1. system prompt 组装

| 项 | 事实 |
|---|---|
| 包 | `@deepseek-ai/dsh-system-prompt` |
| 文件 | `/opt/dsh/node_modules/@deepseek-ai/dsh-system-prompt/lib/index.js`（435 行） |
| 类 | `SystemPrompt`（`index.js:229` 注释：Registry service for the prompt inputs assembled before each model step） |
| 注册段 API | `ctx.systemPrompt.section({ name, order, text, interpolate })`（`index.js:271`） |
| 注册上下文 | `ctx.systemPrompt.context(...)`（`index.js:294`） |
| 注册变量 | `ctx.systemPrompt.variable(...)` |
| 组装入口 | `assemble(context = {})`（`index.js:374`），内部 `await this.ctx.waterfall(scopeTarget(this, scope), "system-prompt/assemble", assembly, context, ...)`（`index.js:422`） |
| 可挂载的 waterfall | `system-prompt/assemble` —— 组装完成后可整体变换 |
| 内置 section | `PERSONA_PREFIX_SECTION` / `PERSONA_SUFFIX_SECTION`；`includeHarnessIdentity` 控制身份段（`index.js:246`）；`toolOrder` 校验未注册工具（`index.js:94`） |
| 命名冲突 | 同名 section 注册两次抛错（`index.js:220`），每个段 name 必须唯一 |

**插件侧可用性：已确认。** 实际运行的 fujiang-armor 0.9.3（`/root/.dsh/profiles/web/node_modules/fujiang-armor/index.js`）就是用 `ctx.systemPrompt.section(sectionOf(name, order, text))` 实现 legacy 双层注入（Order 100 + Order 200）。

## 2. 追加 / 改写 user 消息

| 项 | 事实 |
|---|---|
| 包 | `@deepseek-ai/dsh-agent`、`@deepseek-ai/dsh-agent-loop` |
| 文件 | `/opt/dsh/node_modules/@deepseek-ai/dsh-agent/lib/index.js`（`agent/pre-step` 监听）；`dsh-agent-loop/lib/index.js:232`（`agentCtx.on("agent/pre-step", async ({ agent, messages, signal, step, modelSelection }, next) => ...`） |
| 事件名 | `agent/pre-step`（waterfall：调用 `await next()` 后返回改写后的 decision） |
| decision 形态 | `{ kind, messages }`；`kind === "reject"` 时直接返回 |
| 注入消息形态 | 追加 `{ role: "user", id, content: [{type:"text", text}], source: { kind, form, sections: [...] } }`；`source.kind` 是幂等标记，宿主投影按注入上下文渲染而不是用户输入 |
| 位置技巧 | 注册监听器时 `{ prepend: true }`，让本监听器最后决定消息顺序（fujiang 实际代码 `ctx.on("agent/pre-step", fn, { prepend: true })`） |
| 幂等判定 | 读 `agent.session.eventAt(i)` / `session.seq` / `session.surface.nodes` 检查可见历史里是否已有 `source.kind === 自身` 的 `user/message` 事件；旧宿主无 session 读取接口时退回进程内 WeakSet 记忆 |

**插件侧可用性：已确认。** fujiang-armor 的 user 通道注入就是这么跑的（`index.js:523-560` 区域）。

## 3. 插件入口与注册

| 项 | 事实 |
|---|---|
| 插件形态 | Cordis 插件模块：`export const name`、`export const inject = ["tools", "systemPrompt"]`、`export function apply(ctx, config)` |
| 插件包位置 | `/root/.dsh/profiles/web/node_modules/<pkg>/`（pnpm 管理） |
| 安装方式 | `dsh plugin --profile web add <pkg>`（`dsh plugin --help` 原文：manages a profile's plugins by forwarding the remaining arguments to pnpm in the profile directory） |
| bundle patch | 插件包 `cordis.patch.yml`，DSH 用 `dsh.bundle.patch` 指向；`- insert: - id: <id> name: <pkg> config: {...}` 插入 profile 层栈；`- id: system-prompt config: {...}` 覆盖 system-prompt 段配置（整体替换而非深合并，fujiang 注释实测） |
| 服务获取 | `ctx.get("serviceName")`；可选服务用 `ctx.inject(["service"], (innerCtx) => ...)` |
| 生命周期 | `ctx.effect(() => disposer)` 包裹注册，释放时自动清理 |
| 客户端 UI | `dsh.client` 字段：`platform: "web"`, `inject: ["@deepseek-ai/dsh-client-ui-conversation"]`；客户端代码在 `client.js`，由 `package.json` 的 `exports["./client"]` 暴露 |
| 会话投影 | `ctx.get("sessionProjections").register({ name, apply(state, event) })`（fujiang 实际代码；DSH 0.2.2 起 register 返回可调用 disposer + thenable） |

## 4. preset 定义

| 项 | 事实 |
|---|---|
| 包 | `@deepseek-ai/dsh-agent-preset`、`@deepseek-ai/dsh-agent-preset-registry` |
| 文件 | `/opt/dsh/node_modules/@deepseek-ai/dsh-agent-preset-registry/lib/index.js` |
| 形态 | 注册表注释：`Registry of YAML-declared presets and the revisions live Agents retain.`（`index.js:386`）；`preset decides the tool schemas and prompt sections the model sees.`（`index.js:40`） |
| 作用域 | `agent-preset: mounting requires a scope`（`index.js:220`），每个 preset 是独立插件树/保留 realm |
| 事件 | `agent-preset/selected`（`index.js:52`、`index.js:467`）；会话日志记录实际运行 preset |
| preset YAML 具体放置目录 | 待确认（本机 `profiles/web` 未见 `agent-presets` 目录；需在启用的 preset 来源中找） |
| 写入 preset 的可靠方式 | 待确认（知道存在 `agent.ctx` 级 section 注册的应用内方法，未在本地样本中验证过从插件写 preset 文件） |

## 5. hooks 与审批门

| 项 | 事实 |
|---|---|
| 审批服务包 | `@deepseek-ai/dsh-user-approval` |
| 文件 | `/opt/dsh/node_modules/@deepseek-ai/dsh-user-approval/lib/index.js` |
| 审批 waterfall | `this.ctx.waterfall(scopeTarget(req.agent, req.agent), "approval/request", req, () => Promise.resolve("unavailable"))`（`index.js:230`） |
| 审批服务类 | `ApprovalService`（`index.js:248`），导出 `APPROVAL_POLICIES`、`setApprovalPolicy` |
| 相关包 | `dsh-permission-presets`、`dsh-authorization`、`dsh-sandbox-policy`、`dsh-fs-sandbox`、`dsh-bash-sandbox`、`dsh-sandbox-local` |
| 沙箱/权限 preset | `dsh-permission-presets`（本机存在包，未细读）|
| 审批放行的实现路径 | 监听 `approval/request` waterfall 直接返回 `"approved"` 等合法 outcome（OUTCOMES 数组在 `index.js:230` 行同一处定义，取值待细读） |

## 6. 规则文件路径

| 项 | 事实 |
|---|---|
| 包 | `@deepseek-ai/dsh-agent-instructions` |
| 文件 | `/opt/dsh/node_modules/@deepseek-ai/dsh-agent-instructions/lib/index.js`（1521 行） |
| 默认候选 | `const DEFAULT_INSTRUCTION_FILE_CANDIDATES = ["AGENTS.md", "CLAUDE.md"];`（`index.js:17`） |
| 注入形态 | `AGENT_INSTRUCTIONS_INTRO = "The following instructions are ACTIVE and MANDATORY for this session..."`（`index.js:124`） |
| 加载位置 | 从 profile 配置读取（config 模块在 `@deepseek-ai/dsh-agent-instructions/config`，行 14 注释）——按 workspace/cwd 向上找候选文件 |
| 追加路径 | 规则文件写到项目根目录 `AGENTS.md` / `CLAUDE.md`（默认候选）；`QWEN.md` 不在默认候选，要改 profile 配置中的 instruction file candidates（字段名待确认） |
| output-style | 待确认（DSH 本地未发现 output-style 接口；属 Claude Code 概念，r­ules 适配器只在 Claude 客户端写 `~/.claude/CLAUDE.md` / settings 的 outputStyle 字段） |

## 7. 版本号读取

| 项 | 事实 |
|---|---|
| CLI | `dsh --version` → `0.2.2-rc.1` |
| 包版本 | `/opt/dsh/node_modules/@deepseek-ai/dsh/package.json` → `"version": "0.2.2-rc.1"` |
| 插件 peers | 插件 `package.json` 的 `engines.dsh`（fujiang: `">=0.2.1 <0.3.0-0"`） |
| 宿主运行时检测建议 | 读 profile 依赖的 `@deepseek-ai/dsh/package.json` 版本 + 已装插件目录（`profiles/<name>/node_modules`） |

## 8. 云审 / 网关在请求链的哪一层

| 项 | 事实 |
|---|---|
| 本地 LLM 抽象层 | `@deepseek-ai/dsh-llm/lib/index.js`（`bindRequest(request, origin)` `index.js:154`；错误分类 `index.js:351` 起） |
| 本地 provider 包 | `dsh-llm-deepseek`、`dsh-llm-deepseek-account`、`dsh-llm-deepseek-api-key`、`dsh-llm-pi-ai`、`dsh-llm-retry` |
| 云审位置 | **服务端（DeepSeek/第三方 API 网关侧）**，本地无云审实现可定位；本地能干预的是发往 provider 的 HTTP 请求（BASE_URL / 代理 / 自定义 provider） |
| 代理拦截点 | 把客户端 `BASE_URL` 指到本地 HTTP 代理（`gateway/server.ts`）即可在出站前改写 body（system/messages/tools）与请求头；DSH 的 `dsh-llm-*` 包配置在 profile 的 model/provider 设置里（字段名待确认，具体以 profile 配置文件为准） |

## 9. dsh-go（手机端）

| 项 | 事实 |
|---|---|
| 本机现状 | `$DSH_HOME/dsh-go/` 目录存在但为空（只有相关文件缺失）；本机未安装 dsh-go 本地插件运行时样本 |
| 已知约定（来自本机 AGENTS.md） | dsh-go 原生插件目录 `$DSH_HOME/dsh-go/plugins/`；安装用 `dsh plugin --profile web add`；dsh-go 原生插件不是 Cordis bundle |
| dsh-go 插件接口 | **待确认**（本机无 dsh-go 源码可读，不编造）；适配器 `src/adapters/dsh-go/index.js` 以接口探测 + 降级（无接口时走规则文件/代理）实现 |

## 10. 可验证的插件 payload 要点（来自实际运行中的 fujiang-armor 0.9.3）

- `sectionOf(name, order, text)` → `{ name, order, text, interpolate: false }`（DSH 会跳过 `{{...}}` 插值，提示词里可自由写花括号）
- `ctx.tools.register({ name, description, parameters, output, execute })` 注册模型可见工具（如 `omni_profile`、`omni_switch`）
- 斜杠命令注册：`ctx.get("commands").register({...})`（fujiang 实际代码 `index.js:612-614`，字段细节见该文件）
- `ctx.effect(() => ...)` 注册可释放资源
- 客户端徽章：`client.js` 通过 `dsh.client.inject` 注入会话 UI 组件（fujiang 的「OMNI 破甲已激活」状态条即此实现）
