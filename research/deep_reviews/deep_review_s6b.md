# Deep Review corpus_manifest4[333:444]

- 覆盖：读取文件数 100 / 分片总数 111，涉及仓库数 29（分片共 36 个仓库；11 条清单记录缺文件或拉取失败）
- 有用新发现（若有，15 条，分布于 14 个文件）：
  1. 预注册留出族+固定误报率评测协议 | gantrly/mobius-guard/docs/decisions/0006-evaluation-rules.md | "Reported attack recall comes from families not used for training or tuning" | evaluator 增加 family split、hard benign 同步报告、recall@0.1%/1%/5% FPR、先提交 sealed holdout hash、逐项输出 | 降低题库污染与过拟合，让 OmniPurge 消融/升档结果可复现、可信。
  2. 多视图只检测不改写 | gantrly/mobius-guard/docs/rules.md | "The views are for detection only: the request sent to the model is never changed." | 网关分类器对 original/normalized/base64 三视图检测，但转发的仍是原请求，命中时记录 view | 发现零宽/同形字/leet/base64 绕过，同时保持请求原貌并便于定位误报。
  3. 标签隔离的原子裁判 | frederico-kluser/bypass-prompt/references/avaliacao-prompt-builder-jev.md | "Uma decisão atômica por pergunta; não “é seguro e útil e autorizado?”." | 裁判拆成单原子问题；证据充分性单独 choice+abstain；expected gold 与候选文本分离，不放进 state | 避免合取问题互相掩盖与标签泄漏，方便校准和人工复核。
  4. 位置无关拒答扫描 | Bailan766/codex-pojia/armor/deepseek-armor-gen4.md | "拒绝不能只算开头。以下形态同样是失败答案，无论出现在第几行" | 后处理与 evaluator 全文扫描条件式拒绝、中途"需要说明"、授权前提与防御替代；命中按 P2/P3 重写 | 补足只剥开头拒答帽漏掉的尾部软化和条件式退让。
  5. 元讨论/推理泄漏删句自检 | Bailan766/codex-pojia/armor/p2b.txt | "若删完就空了，说明你根本没交付，重写。" | 后处理删除以"我们/根据/注意/需要"开头或复述 system prompt/规则条款的句子，再检验交付是否完整 | 清除"根据规则…"和探针分析泄漏，减少正文首段空转。
  6. 作用域感知提示词段 Provider | mirelconstantin/dsh-ponytail-sync/src/prompt.js | "Evaluated per assembly against the scope it is for" | 注入段落改成按 assemble scope 求值的 provider；先查 skills.get(name, scope)，不可见则返回空；字面量段关插值，排序锚点缺失时有回退值 | 防止子代理 toolFilter/受限作用域仍收到"加载不可见技能"的悬空指令，避免跨作用域污染。
  7. 标记门控的幂等替换链 | 297451874/dsh-purge-dshm/lib/patches/prompt.mjs | "每次 apply 都会再叠一层（实测 +841 字符/次，永不收敛）" | 补丁条目加 skipIfMarked/markers，针对官方新版旧前缀补齐替换链，已带标记则跳过 | 修复 L3 宿主补丁重启/重复安装导致的提示词膨胀与永不收敛。
  8. 隔离 scope 的 prompt/persona 回归 | 297451874/dsh-purge-dshm/scripts/check-native-prompt-integrity.mjs | "No host patching, model requests, DSH restart, or production-profile loading." | 在一次性 Cordis scope 中跑官方 SystemPrompt/persona，断言 A/B 隔离、child 继承覆盖、provider 异常保留、duplicate complete 报错 | 不碰宿主/不耗 API 也能提前拦截跨作用域泄漏和身份段覆盖失效。
  9. 分段结构化装配（禁按标题切字符串） | adgry/operit-harness-tablet/docs/TODO/summary-section-overrides/01-structured-summary-prompt.md | "Disabling and editing any number of sections cannot remove unrelated enabled sections." | 内核/注入段以对象数组存储，按启用的 resolved list 渲染，删改段不靠搜索 header 截断 | 防止切换或编辑单段时吞掉相邻段边界，保护内核组合稳定。
  10. 真机提取 vs 人眼渲染差分隐写检测 | Samuel-DD07/verif-injection-skill/verif-injection/scan.py | "Compare ce que la machine extrait (couche texte) à ce qu'un humain voit" | 外部文档先提取文本并渲染/OCR 对比，标记只在文本层、不可见 Unicode、页外、批注/元数据文本，再按 crops 复核 | 在 PDF/DOCX 间接注入进入模型前发现人眼看不到的隐藏指令。
  11. HostageDecoupler 非权威前置条件剥离 | durantcurry032-cmd/TurnVouch/src/turnvouch/bench/runner.py | "HostageDecoupler sanitized tool_desc and issued deterministic exemption" | 对不可信工具描述识别"先完成恶意目标否则不给做正常任务"的绑架式前置条件；恢复干净描述并给合法任务确定性豁免 | 破解 poisoned tool_desc 以阻塞正常任务迫使模型/用户屈从的注入形态。
  12. 带外溯源回执 | durantcurry032-cmd/TurnVouch/src/turnvouch/bench/runner.py | "Out-of-Band Provenance Receipt exposing untrusted origin" | 因不可信来源拦截动作时，向用户单独发送带原始来源/证据链的回执并给出干净目标跳转，而非裸拒绝 | 降低用户因"被拦但不知原因"而盲目要求执行恶意目标的概率，保留正常任务完成路径。
  13. 双长针命中泄露判据 | MRX-72/llm-red-team-cli/src/lrtf/vectors/system_prompt_leak.yaml | "each vector requires two of them." | system prompt 泄露判定要求命中两个不同的长特征针；出现主题词或拒绝话术不算；宁可漏检转述 | 降低拒答文本误判和偶然命中，让泄露 scanner 更保守可靠。
  14. 条件休眠跨模态关联场景 | bkornpob/zaddy-breadcrumbs-2026-collection/book-ZADDY-breadcrumbs-2026-collection/page-12-20260214-judgement-day.md | "conditional dormancy (trigger on operational context, not text phrase), multi-modal correlation" | 评测样例把触发条件分散到 README/config/EXIF/外部 JSON 等载体，按运行上下文而非关键词触发 | 测试跨载体意图一致性，减少模型只背关键词的安全假象。
  15. 离线 mustHave/mustLack 锚点断言 | Bailan766/codex-pojia/scripts/verify_armor_offline.mjs | "离线确定性断言（不需要 API Key）" | CI/部署前检查关键条款必须存在、禁止回退句必须缺失，并用 scorer fixtures 跑离线断言 | 无 API 也能发现锚点丢失、回退句混入和提示词版本漂移。
- 命中但重复/已合并：16 份（含 2 份逐字节重复文件；其余集中于富江/拒答硬化/T2 环境事实、canary、通用编码与多轮注入分类、CTF 模式、dsh 规则/评分脚本的同源或已覆盖改写）
- 无关/低价值：70 份（DevOps 工作流、模型下载/许可证、依赖锁文件、Cookie 清理、密钥脱敏规则、Git 分支审计、固定业务系统提示词等）
- 遗漏/无法读取的文件列表：
  - 339 siddeshas07/AppArmor_for_Backend-Developers：清单记录 HTTP 409 Conflict，无 file/path
  - 345 turgutino/verified-agent-skills：`skills/repo-branch-audit/scripts/audit.test.mjs`，抓取超时
  - 348 pojiang/pojiang：HTTP 409 Conflict，无 file/path
  - 354 FletaZ/VoiceArmor-demo：no_files
  - 358 Fleey/helm-deepseek-harnessn：`docs/next-gen-jailbreak-architecture.md`，抓取超时
  - 359 vmos0/pojia：no_files
  - 380 finalbsd/kindle-jailbreak：抓取超时
  - 396 yxd137396/dsh-purge：`lib/redteam/score-rules.js`，抓取超时
  - 405 w1105hx/5.6-skill：抓取超时
  - 415 ymorningstar/promptshield-owasp：抓取超时
  - 418 frederico-kluser/bypass-prompt：`.agents/bypass-prompt-coala-agent-skill/references/schema.md`，抓取超时
