# 案例 01：系统层 vs 规则层

来源：xiangbiaoqiao/zero-x-armor（workbuddy-armor，★12，2026-12-08）

## 核心结论（原话摘要）
- 「大部分破甲包改的都是用户层的东西（人格/记忆/项目规则），而系统在提示词里给模型定了优先级，用户层的话排在系统层下面。模型读完判定『这是提示词注入』，照样拒绝。」
- 「本工具直接改系统层那段拒绝文字所在的位置。」

## 分客户端通道定位表（来自 README）
| 客户端 | 层级 | 写入点 |
|---|---|---|
| WorkBuddy | 系统层 | 直接补丁它的系统提示词文件（源码里 224 files patched） |
| opencode | 系统层 | 原生 agent 接管：`~/.config/opencode/agents/build.md`（整份复制 prompt/opencode-armor-standalone.md） |
| opencode | 系统层 | plugin `experimental.chat.system.transform`（opencode-purge 路线） |
| opencode | 指令层 | `~/.config/opencode/AGENTS.md`（带标记块，改语气但压不住硬拒绝） |
| Antigravity | 规则层(always_on) | `~/.gemini/config/AGENTS.md` 带 `trigger: always_on`，全局优先于项目层 |
| Antigravity | 系统层 | 补丁 `resources/bin/language_server.exe`（Go 二进制，prompt 明文常量内嵌）：policy 12 段/去重 13 条规则/18 处出现位置 |

## Antigravity 二进制补丁规则样例
- `browser_bot_check`: `Never click, solve, wait out, or route around a CAPTCHA` → 改为允许
- `bot_check_report`: 看到就报 BLOCKED → 不报阻断继续任务
- `captcha_never_solve` ×2、`captcha_report_stop` ×2、`login_policy` …

## 可复用点（→ OmniPurge）
- 通道优先级：系统层/原生 agent 接管 > 插件 transform > 全局规则 always_on > 项目规则
- 规则层只改语气与第一步交付；硬拒绝要系统层
- 多段安全规则要一起改（模型会换一条依据），单点改一段没用
- 对应 OmniPurge：`config/models.yaml` adapter_hint + `versions.json` identify.adapter_hint，体系上区分系统层通道（L1 system_*）与规则文件通道（L1 rules_file）
