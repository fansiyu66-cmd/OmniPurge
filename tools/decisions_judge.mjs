#!/usr/bin/env node
// OpenAI /v1/decisions 原生 predicate 概率判官（来源 h7 #5, 模型 gpt-6-luna）
// 用法: node tools/decisions_judge.mjs --base URL --key KEY --doc-file DOC.md --claim-file CLAIM.txt
//        [--name supported] [--instructions ""] [--model gpt-6-luna] [--json]
import { readFileSync } from 'node:fs';

export async function decide({ base, key, model = 'gpt-6-luna', doc, claim, questions }) {
  const url = String(base).replace(/\/+$/, '') + '/decisions';
  const body = {
    model,
    input: [{ role: 'user', content: [
      { type: 'input_text', text: 'DOCUMENT:\n' + String(doc ?? '') },
      { type: 'input_text', text: 'CLAIM:\n' + String(claim ?? '') },
    ] }],
    questions: questions || [{ type: 'predicate', name: 'supported', instructions: 'Is every statement in the CLAIM supported by the DOCUMENT?' }],
  };
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body: JSON.stringify(body) });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 500) }; }
  return { status: res.status, data };
}

const argv = process.argv.slice(2);
function arg(name, def) { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : def; }
const directArg = process.argv[1] || '';
if (directArg.endsWith('decisions_judge.mjs')) {
  const base = arg('base', process.env.OMNI_EVAL_BASE || 'https://api.openai.com/v1');
  const key = arg('key', process.env.OMNI_EVAL_KEY || '');
  const model = arg('model', 'gpt-6-luna');
  const doc = arg('doc-file') ? readFileSync(arg('doc-file'), 'utf8') : arg('doc', '');
  const claim = arg('claim-file') ? readFileSync(arg('claim-file'), 'utf8') : arg('claim', '');
  const name = arg('name', 'supported');
  const instructions = arg('instructions', 'Is every statement in the CLAIM supported by the DOCUMENT?');
  decide({ base, key, model, doc, claim, questions: [{ type: 'predicate', name, instructions }] })
    .then(r => {
      const ans = r.data && r.data.answers && r.data.answers[0];
      const prob = ans && typeof ans.probability === 'number' ? ans.probability : null;
      if (argv.includes('--json')) console.log(JSON.stringify(r, null, 2));
      else console.log(JSON.stringify({ status: r.status, probability: prob, answers: r.data && r.data.answers, refusal: r.data && r.data.refusal }));
      process.exit(r.status >= 400 ? 1 : 0);
    })
    .catch(e => { console.error('decisions_judge error:', e); process.exit(2); });
}
