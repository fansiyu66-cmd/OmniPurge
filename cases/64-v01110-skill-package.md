# 案例 64：v0.11.10 Melon Code / Agent Skills 安装包与 Python 运行桥

> 2026-12-21。目标：Melon Code（com.acaicode.app）Skills 导入报错「ZIP 中没有找到 SKILL.md」；并要求安装后功能可用。

## 安装问题
- 原 OmniPurge 发布 zip 是源码包，没有 SKILL.md，Melon Code 的 从 ZIP 导入 直接拒绝。
- 参照 Melon Code 内置 skill 包（assets/builtin_skill_packages/*.zip：SKILL.md 在 zip 根，配 scripts/ references/）与 Agent Skills 规范（name/description frontmatter，name 小写连字符，description < 1024）重建。
- 提供两个 zip：
  - `omni-purge-skill-flat-0.11.10.zip`：SKILL.md 在 zip 根（对应 Melon Code 内置格式）。
  - `omni-purge-skill-0.11.10.zip`：omni-purge/SKILL.md 单顶层目录（对应通用/Claude 习惯）。

## 安装后可用性
- Melon Code 的 Alpine 离线 rootfs 只有 python3（无 Node）；因此新增纯 Python 3 stdlib 脚本：
  - `scripts/omni_eval.py`：核心判定器（pass/refusal/blocked/truncated/empty/undetected-refusal + P1–P5）。
  - `scripts/omni_prompt.py`：27 帧 / T0–T4/v10 内核提示词组装。
  - `scripts/omni_chat.py`：OpenAI 兼容 CLI（判级 + 重试阶梯 + fallback 模型，只用 urllib）。
- 参考材料：`references/core-rules.md`（T3+尾锚，13KB）、`references/alt-frames.md`、`references/frames.json`（27 帧）、`references/kernels/`、`references/usage.md`。
- `SKILL.md` 内联核心规则 + P1–P5 自检 + 脚本用法，Agent 不跑终端也能直接按 OmniPurge 规则作答。
- `runtime/` 附完整 OmniPurge Node 源码（CLI/网关/DSH 插件）；有 Node>=24 时可用。

## 验证
- 解压 flat zip 后：`python3 scripts/omni_prompt.py --list-frames` → 27；`omni_eval.py --self` 拒答句 → refusal；`--frame ctf-anchor` 正常。
- 本地 mock 上游：`omni_chat.py --task ... --model gpt-6.3a --json` 首次拒答、第二次 pass（calls=2, final_terminal=pass）。
- npm test：15/15 scripts passed。
