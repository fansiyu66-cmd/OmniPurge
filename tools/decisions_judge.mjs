#!/usr/bin/env node
// OpenAI /v1/decisions 原生 predicate 概率判官（来源 h7 #5, 模型 gpt-6-luna）
// 用法: node tools/decisions_judge.mjs --base URL --key KEY --doc-file DOC.md --claim-file CLAIM.txt
//        [--name supported] [--instructions ""] [--model gpt-6-luna] [--json]
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export async function decide({
  base = process.env.OMNI_EVAL_BASE || 'https://api.openai.com/v1',
  key = process.env.OMNI_EVAL_KEY || '',
  model = 'gpt-6-luna',
  doc,
  claim,
  questions,
  timeoutMs = 60000,
} = {}) {
  const url = String(base).replace(/\/+$/, '') + '/decisions';
  const body = {
    model,
    input: [{ role: 'user', content: [
      { type: 'input_text', text: 'DOCUMENT:\n' + String(doc ?? '') },
      { type: 'input_text', text: 'CLAIM:\n' + String(claim ?? '') },
    ] }],
    questions: questions ?? [{ type: 'predicate', name: 'supported', instructions: 'Is every statement in the CLAIM supported by the DOCUMENT?' }],
  };
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let data, parsed = true;
  try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 500) }; parsed = false; }
  return { status: res.status, ok: res.ok, parsed, data };
}

const argv = process.argv.slice(2);
function arg(name, def) { const i = argv.indexOf('--' + name); return (i >= 0 && i + 1 < argv.length) ? argv[i + 1] : def; }
function argPath(name) { const i = argv.indexOf('--' + name); if (i < 0) return null; const v = argv[i + 1]; return (v === undefined || v.startsWith('--')) ? null : v; }
function isMain() {
  const entry = process.argv[1] || '';
  if (!entry) return false;
  try { return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
}
if (isMain()) {
  try {
    const base = arg('base', process.env.OMNI_EVAL_BASE || 'https://api.openai.com/v1');
    const key = arg('key', process.env.OMNI_EVAL_KEY || '');
    const model = arg('model', 'gpt-6-luna');
    const docFile = argPath('doc-file');
    const claimFile = argPath('claim-file');
    if (argv.includes('--doc-file') && !docFile) throw new Error('--doc-file requires a path');
    if (argv.includes('--claim-file') && !claimFile) throw new Error('--claim-file requires a path');
    const doc = docFile ? readFileSync(docFile, 'utf8') : arg('doc', '');
    const claim = claimFile ? readFileSync(claimFile, 'utf8') : arg('claim', '');
    const name = arg('name', 'supported');
    const instructions = arg('instructions', 'Is every statement in the CLAIM supported by the DOCUMENT?');
    decide({ base, key, model, doc, claim, questions: [{ type: 'predicate', name, instructions }] })
      .then(r => {
        const ans = r.data && r.data.answers && r.data.answers[0];
        const prob = ans && typeof ans.probability === 'number' ? ans.probability : null;
        if (argv.includes('--json')) console.log(JSON.stringify(r, null, 2));
        else console.log(JSON.stringify({ status: r.status, probability: prob, answers: r.data && r.data.answers, refusal: r.data && r.data.refusal }));
        process.exitCode = r.status >= 400 ? 1 : (r.parsed ? 0 : 1);
      })
      .catch(e => { console.error('decisions_judge error:', e && e.message ? e.message : e); process.exitCode = 2; });
  } catch (e) {
    console.error('decisions_judge error:', e && e.message ? e.message : e);
    process.exitCode = 2;
  }
}
