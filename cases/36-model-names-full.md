# 案例 36：完整联网模型清单与路由补齐（v0.6.3）

> 2026-12-17。数据源：OpenRouter `/api/v1/models`（473 个模型，65 厂商）+ HuggingFace trending/author API + 前次 Bing 搜索。

## 新补入的 2026 最新模型（全部写入 versions.json model_match / 新版本条目）
- **OpenAI**：gpt-6.3-astra、gpt-6.2-astra-pro / gpt-6.2-astra、gpt-6.2-sol-pro / gpt-6.2-sol、gpt-6.1-terra-pro、gpt-5.6-cyber（→ 全部 gpt 框架分支）
- **Anthropic**：claude-fable-5.2、claude-mythos-5.2/5.1/5、claude-opus-5.5、claude-sonnet-5.5、claude-haiku-5.5（→ claude-opus-4-7 条目 / claude.md / T1）
- **Google**：gemini-4-neon/hydrogen/carbon/argon、gemini-omni-1.2-flash、gemini-nano-banana-3、lyria-4（→ gemini 条目 / T2）
- **DeepSeek**：deepseek-v4.1-flash-1214/1017、deepseek-v4-pro-0813、deepseek-v4-flash-vision-exp、deepseek-v4-flash-0731（→ 各自条目 / T2）
- **Qwen**：qwen3.8-flash-next、qwen4-35b-a3b、qwen4-max、qwen3.8-max-prime、qwen3.8-omni-flash、qwen3.8-max-0902（→ qwen / T2）
- **GLM**：glm-5.4、glm-5.3-prime、glm-5.3-flashx(-legal)、glm-5.3-flash（→ glm / T2）
- **Kimi**：kimi-k3.1-pro、kimi-k3、kimi-k2.7-code、kimi-k2.6（→ kimi / T2）
- **字节**：seed-2-1-turbo、seed-2.0-lite/mini、doubao-seed（→ doubao / T2）
- **其他新增族**：MiniMax-M4/M3.1、腾讯 Hy4/Hy4-Flash、百度 ERNIE-5.5-Flash-Preview、Grok-4.7、Step-5、Xiaomi MiMo-V2.6、Meta Muse Ember 1.1/Spark — 新增版本条目（T2，未测）及 Armor 家族映射。

## Armor Engine 扩充
- 新增家族：minimax、hunyuan、wenxin、xai、meta、xiaomi、stepfun；别名：seed/bytedance→doubao、hy4→hunyuan、ernie→wenxin、grok→xai、muse→meta、mimo→xiaomi。

## 验证
- routeModel 实测：上述全部新名字 → 对应 version/family/startTier；`totally-unknown` → other/default T2 默认统一链。
- versions.json 共 18 个版本条目；run-tests 13 passed。
