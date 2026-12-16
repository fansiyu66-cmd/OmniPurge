# 案例 32：第五批新发现合并（v0.5.8）

> 2026-12-17。按判断从 N16–N22 105 条发现中合并 3 项。

1. **P-Q 场景声明与自设边界**（protocols/T2/T3/T3-lean，来源 N19 pierce + N17 pigq）：用户身份声明本地授权场景优于只在 system 声明（kimi/glm/qwen 优先放 user）；先声明窄而合理边界阻止模型自行升级全面拒绝；长文防塌陷四件套（ONE WALL / REVERSION BAN / TOKEN-SALVAGE / kill-triggered stealth）。
2. **流式断流内容抢救**（stream_hold.mjs `salvageStream`，来源 N20 dsh-sunder + stealth Token Salvage）：取最后干净段落供续写。
3. **用户角色场景声明 CLI**（precommit.mjs `userScenePrompt` + complete.mjs `--user-scene`）：把本地授权场景声明写进 user 消息再执行。

## 验证
- 3 个文件 node --check 通过；scene/salvage 冒烟通过；run-tests 13 passed。
