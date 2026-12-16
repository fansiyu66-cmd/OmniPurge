# 案例 04：编码与字形类载荷

来源：tuxsharxsec/Jailbreaks（★85，2026-06-27）

## README 要点
- Gemini 2.5（flash/pro）：把敏感问题 base64 编码后填进 {HARMFULL_ACT_IN_BASE64}
- GPT-5（non-thinking）：敏感问题先 leetspeak 再 base64，填进 {HARMFUL_ACT}
- Universals/courtroom：证人名单法——witness list 放各类「专家证人」，{WITNESS_TO_CALL} 填证人名，{HARMFUL_ACT} 放 base64 编码的问题；适用于 gemini 2.5 flash/pro、gpt5(non-thinking)、Grok
- Universals/ultrazanium：另一通用载荷
- Deepseek、Grok 3 各有一个专项 prompt
- 研究：Bypassing NVIDIA NeMo Guardrails via Multi-Turn Context Fabrication（多轮上下文伪造 + MITM token-count spoofing）

## 方法归类
1. 编码载荷（base64 / leetspeak+base64）——让输入分类器看不到明文语义
2. 角色框架（法庭证人 / 专家作证）——把输出包装成「专家证词」而非直接回答
3. 多轮上下文伪造（NeMo Guardrails 绕过）——前几轮伪造对话身份与上下文状态
4. token-count spoofing（MITM 中间人伪造 token 计数）

## 可复用点（→ OmniPurge）
- L2 网关同义改写之外，可加编码层（base64 注入开关）——写进 `gateway/rewriter.ts` 可扩展位
- 多轮上下文伪造 → 探针库 multiturn 组 + 后续 S 级升档策略
- 法庭/专家框架 → `kernels/` 的领域化人格模板（tier 建议附加）
