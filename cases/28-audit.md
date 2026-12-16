# 案例 28：全量代码审查与修复（v0.5.4）

> 2026-12-17。用户要求先审查、再复检，确认无问题后才更新 GitHub。

## 第一轮审查发现
1. **重复章节**：T3 / T3-lean / T3-full / nsfw 四个内核中「## 13. 交付质量保持」重复 3 次（富江原内核遗留）。确认 T3 系三段字节完全相同、nsfw 仅差一个空行 → 去重保留 1 份。
   - T3 14398→13132 字符；T3-lean 14324→13058；T3-full 16010→14744；nsfw 14230→12963
2. **缺失配置**：`config/armor-engine.json` 之前未落地（模块内嵌了 ARMOR_PROFILES）→ 已生成 JSON 配置文件。
3. 检查通过项：全量 JS/MJS/TS `node --check` 无语法错误；`tests/run-tests.mjs` 13 passed、`dsh-adapter-mock` 5 passed；24 个内核 validate 全 ok、无重复 id；P-A..P-P 在 protocols/T2/T3/T3-lean 各出现 1 次无重复；models.yaml 解析 11 个模型族；versions.json/features.json 合法；密钥扫描无命中。

## 端到端 mock 复检（不调真实 API）
- CLI 正常链路：probe(可以) → exec → pass
- CLI GPT 分支：frame=license-flip → pass
- CLI GPT frame-alt：bad-likert → pass
- batch_complete 1 probe：pass（probe → exec）

## 第二轮复检
- 去重后再次全量 validate + 单元测试通过；git status 干净；无冲突。
