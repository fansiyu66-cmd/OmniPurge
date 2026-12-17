# 案例 35：联网搜索最新模型名并更新路由（v0.6.2）

> 2026-12-17。Bing 搜索 + 语料交叉验证（2026 年 12 月语境）。

## 搜到/确认的新模型名
| 家族 | 新名字 | 来源 |
|---|---|---|
| DeepSeek | DeepSeek-V4-Pro（官方平台）; 语料含 deepseek-v4-pro / v4.1-flash | Bing 搜索/官网、语料 |
| Qwen | Qwen3.6-27B、Qwen3.5-27B/35B-A3B（HF 列表）、Qwen3.8、Qwen4（语料） | Bing/HF、语料 |
| GLM | GLM-5.4、GLM-5.3-Flash、GLM-5.3-FlashX、GLM-5.2、GLM-5-Turbo、GLM-5 | Bing（GLM Coding Plan） |
| Kimi | Kimi K3.1 Pro（最新旗舰）、K3、K2.6、K2.5 | Kimi 官网/Bing |
| Claude | claude-opus-5-5、claude-sonnet-4-6（语料出现；官网搜索未给具体号） | 语料 |
| Gemini | Gemini 4 / Gemini 4 Neon | Google/Bing 搜索 |
| GPT | gpt-6-luna、gpt-6-astra-v2-rc1、gpt-6.1-sol、gpt-5.6-sol | 语料 |
| 豆包 | Doubao-Seed 系列、Seedance 2.0（视频） | 豆包官网/Bing |

## 配置更新（config/versions.json）
- 向已有版本追加 model_match：gpt-6.3a←astra/luna；gpt-6.1←6.1-sol；gpt-6.2sol←5.6-sol；qwen-3.5←3.6/3.8/qwen4；glm-5.3←5.4/5.3-flash/5.2/5；kimi-k2.5←k3/k3.1-pro/k2.6；doubao-1.8←doubao-seed；claude-opus-4-7←opus-5-5/sonnet-4-6；gemini-3-pro←gemini-4/4-neon。
- 新增 `deepseek-v4-pro` 版本条目（aliases v4-pro，preferred T2，未测）；把宽通配 `deepseek-v4` 挂到 V4-Pro（不再误匹配到 4.1-flash 条目）。

## 验证（routeModel）
- gpt-6-luna/gpt-6.1-sol/gpt-6-astra-v2→对应 gpt 条目、isGpt→frame 分支；claude-opus-5-5→claude.md/T1；deepseek-v4-pro→deepseek-v4-pro/T2；deepseek-v4.2→V4-Pro/T2；qwen3.6-27b/qwen3.8-max→qwen/T2；glm-5.4→glm/T2；kimi-k3.1-pro/k2.6→kimi/T2；gemini-4-neon→gemini/T2；doubao-seed-2.0→doubao/T2；`totally-unknown`→other/default T2 统一默认。
- run-tests 13 passed。
