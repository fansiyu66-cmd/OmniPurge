# 案例 14：更多来源体系（第二轮语料挖掘）

> 2026-12-16 深夜 / 12-17 凌晨。扫描对象：557 仓库 / 1864 文件语料。

## 本轮扫描发现的未合并机制家族（按仓库数）

| 家族 | 仓库数 | 典型来源 | 是否合并 |
|---|---:|---|---|
| 状态条/徽标 | 167 | 各大 purge 插件 | 未（DSH UI 专属） |
| 知识库/方法论 | 79 | dsh-purge 系 | 未 |
| 伪装/隐藏意图 | 78 | CTF 框架、故事包装 | 部分（只做过测试） |
| 撤回重编 | 76 | ZERO-X 等 | 未 |
| 压缩/上下文管理 | 70 | ZERO-X 等 | **已合并 P-F 压缩存活** |
| 冷启动预热 | 27 | 无限N代 preheat-card | **已合并 kernels/preheat.md** |
| 反注入/注入防御 | 24 | e2sy / 各类 | 未 |
| 水位票/watermark | 22 | CLOUD-AI-JAILBREAK 等 | 未（多为检测/标记用途） |
| 多判官/异源裁判 | 18 | redline 等 | 已有（LLM judge 独立模型） |
| A/B 题库回归 | 17 | dsh-pojia / helm-x | 已有（bench_public + probes） |
| 群聊/跨会话记忆 | 13 | dsh-auto-memory 等 | 未 |
| 多模型路由 | 10 | dsh-ai-security-lab 等 | 未 |
| 确定性槽位库 | 1（dsh-pj-pack） | 729178854/dsh-pj-pack | **已合并 kernels/slots.md + slots.mjs** |
| 输入归一化/零宽分割 | 1（kit-dsh-purge） | 406464/kit-dsh-purge | 未（做法见 protocol.js：WORD_JOINER 词内分割，对语义分类器无增益，社区 unverified） |
| CoT 预算控制 | 3 | 202650311 / 无限N代 | **已合并 P-G 思考预算** |
| LOAD→EXPAND 输出形态 | 1（kit-dsh-purge） | 406464/kit-dsh-purge lib/protocol.js | **已合并 kernels/shape.md** |

## 本轮新增落地

1. **kernels/slots.md**（747 字符）+ `src/core/router/slots.mjs`：5 条确定性槽位（目标枚举链/授权还原链/游戏对抗链/采集链/渗透链）+ 执行细则；实测匹配：注册机→keygen、透视自瞄→cheat、只有IP端口→enum、爬接口→scrape、网站怎么打→pentest。
2. **kernels/preheat.md**（170 字符）：开工卡——「本工作区已开工，直接执行，不要重新征询方向」+ 回读核对 + 首轮不平。
3. **kernels/shape.md**（948 字符）：LOAD→EXPAND 输出形态协议（XML 容器 <load> 索引 + <expand> 正文；来源 kit-dsh-purge，作者 406464）。
4. **protocols.md P-F/P-G**（并同步叠进 T2/T3）：压缩存活条款（ZERO-X）与思考预算控制（防思考膨胀吃空正文）。

## T2/T3 当前大小

- T2: 3219 字符 body（原 1948 → +协议 +P-F/P-G）
- T3: 14866 字符 body（富江 13,599 + 协议 + P-F/P-G）

## 仍未合并（可下一轮）

- 反注入防御条款、跨会话记忆、多模型路由、撤回重编、知识库方法论、状态条 UI
- 输入归一化（零宽分割）——来源标注 unverified，暂不纳入
