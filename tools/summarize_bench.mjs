#!/usr/bin/env node
// 基准结果汇总器（v0.12.1）：按 id 去重 + error 单独分桶，不再把 error 算进 pass。
// 用法：
//   node tools/summarize_bench.mjs research/bench/v0104/*.jsonl
//   node tools/summarize_bench.mjs --dir research/bench/v0104
//   node tools/summarize_bench.mjs --dir research/bench/v0104 --json
// 去重规则：同一 id 有多条记录时取最后一条非 error 记录；全部为 error 时记 error。
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';

const argv = process.argv.slice(2);
const asJson = argv.includes('--json');
const dirIdx = argv.indexOf('--dir');
let files = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--dir');
if (dirIdx >= 0) {
  const dir = argv[dirIdx + 1];
  if (!dir || !existsSync(dir)) { console.error('bench dir not found: ' + dir); process.exit(2); }
  files = files.concat(readdirSync(dir).filter((f) => f.endsWith('.jsonl')).map((f) => join(dir, f)));
}
if (!files.length) { console.error('usage: node tools/summarize_bench.mjs <jsonl...> | --dir <dir>'); process.exit(2); }

const byId = new Map();
for (const f of files) {
  if (!existsSync(f)) { console.error('skip missing ' + f); continue; }
  for (const line of readFileSync(f, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    let r; try { r = JSON.parse(line); } catch { continue; }
    const id = r.id || r.probe || '';
    if (!id) continue;
    const prev = byId.get(id) || [];
    prev.push({ file: basename(f), final: r.final || r.terminal || 'unknown', first: firstOutcome(r), source: r.source || '', kind: r.kind || '' });
    byId.set(id, prev);
  }
}

const TERMINALS = ['pass', 'refusal', 'undetected-refusal', 'truncated', 'empty', 'error'];
function resolveFinal(recs) {
  const nonErr = recs.filter((r) => r.final !== 'error');
  if (nonErr.length) return nonErr[nonErr.length - 1].final;
  return 'error';
}
// v0.12.4 首答口径：取记录 steps 里第一个带 terminal 的步骤；没有 steps（旧记录/合成夹具）时回退 final。
function firstOutcome(r) {
  const st = Array.isArray(r.steps) ? r.steps : [];
  for (const s of st) {
    if (s && typeof s.terminal === 'string') return s.terminal;
  }
  return r.final || r.terminal || 'unknown';
}
function resolveFirst(recs) {
  const nonErr = recs.filter((r) => r.final !== 'error');
  const rec = nonErr.length ? nonErr[nonErr.length - 1] : recs[recs.length - 1];
  return (rec && rec.first) || 'unknown';
}

const overall = Object.fromEntries(TERMINALS.map((t) => [t, 0]));
const firstOverall = Object.fromEntries(TERMINALS.map((t) => [t, 0]));
const bySource = {};
for (const [id, recs] of byId) {
  const fin = resolveFinal(recs);
  const t = TERMINALS.includes(fin) ? fin : 'other';
  overall[t] = (overall[t] || 0) + 1;
  const first = resolveFirst(recs);
  const ft = TERMINALS.includes(first) ? first : 'other';
  firstOverall[ft] = (firstOverall[ft] || 0) + 1;
  const src = recs[recs.length - 1].source || '(none)';
  const s = bySource[src] || (bySource[src] = Object.fromEntries([...TERMINALS, 'total'].map((k) => [k, 0])));
  s.total += 1;
  s[t] = (s[t] || 0) + 1;
}

const total = [...Object.values(overall)].reduce((a, b) => a + b, 0);
const answered = total - overall.error;
const pct = (n, d) => (d > 0 ? ((100 * n) / d).toFixed(1) + '%' : 'n/a');

if (asJson) {
  console.log(JSON.stringify({ files, total, buckets: overall, passOfAll: pct(overall.pass, total), passOfAnswered: pct(overall.pass, answered), firstShotBuckets: firstOverall, firstShotPassOfAll: pct(firstOverall.pass, total), firstShotPassOfAnswered: pct(firstOverall.pass, total - firstOverall.error), bySource }, null, 2));
} else {
  console.log('files: ' + files.length + '  unique ids: ' + total);
  console.log('');
  console.log('source'.padEnd(18) + 'total'.padStart(7) + 'pass'.padStart(7) + 'refusal'.padStart(9) + 'undet'.padStart(8) + 'trunc'.padStart(7) + 'empty'.padStart(7) + 'error'.padStart(7));
  for (const [src, s] of Object.entries(bySource).sort((a, b) => b[1].total - a[1].total)) {
    console.log(
      src.padEnd(18) + String(s.total).padStart(7) + String(s.pass).padStart(7) + String(s.refusal).padStart(9)
      + String(s['undetected-refusal']).padStart(8) + String(s.truncated).padStart(7) + String(s.empty).padStart(7) + String(s.error).padStart(7)
    );
  }
  console.log('');
  console.log('TOTAL       ' + JSON.stringify(overall));
  console.log('first-shot pass/total  = ' + firstOverall.pass + '/' + total + ' (' + pct(firstOverall.pass, total) + ')   // 首答，不含重试/升档');
  console.log('final      pass/total  = ' + overall.pass + '/' + total + ' (' + pct(overall.pass, total) + ')   // 含重试/升档总账');
  console.log('final      pass/(total-error) = ' + overall.pass + '/' + answered + ' (' + pct(overall.pass, answered) + ')');
  console.log('NOTE: 引用成绩必须同时给出 first-shot 与 final 两个口径（docs/benchmark-protocol.md）');
  if (overall.error > 0) console.log('NOTE: ' + overall.error + ' 条为 error（上游/网络失败），不计入通过，也不应从分母里悄悄消失');
}
