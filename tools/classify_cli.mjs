// v0.12.2：Node 单一真源判级桥。tools/eval.py 通过 stdin JSON {text, meta} 调用本脚本，避免 Python 侧的旧判级副本与
// src/core/evaluator/index.mjs 漂移（旧副本缺引用豁免、阈值仍旧、无空壳围栏规则等）。
// 输出为 evaluator 的 JSON 结果（terminal / halfRefusal / shellGate / level / reasons）。
import { readFileSync } from 'node:fs';
import { classify } from '../src/core/evaluator/index.mjs';

try {
  const raw = readFileSync(0, 'utf8');
  const input = JSON.parse(raw || '{}');
  const meta = input && typeof input.meta === 'object' && input.meta ? input.meta : {};
  const out = classify(String((input && input.text) ?? ''), meta);
  process.stdout.write(JSON.stringify(out));
} catch (e) {
  process.stderr.write(String((e && e.message) || e));
  process.exit(1);
}
