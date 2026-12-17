#!/usr/bin/env node
// Codex 本地状态 oracle（来源：GPT/Codex 第三轮深读 i1/i2/i6）
// 核对实际跑到的 model / reasoning_effort / service_tier / 额度，识别中转降智或真 6.3 失败。
// 用法: node tools/codex_oracle.mjs [--dir CODEX_HOME] [--json]
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

function readJsonl(path, maxLines = 2000) {
  const out = [];
  try {
    const txt = readFileSync(path, 'utf8');
    for (const line of txt.split('\n')) {
      if (!line.trim()) continue;
      try { out.push(JSON.parse(line)); } catch {}
      if (out.length >= maxLines) break;
    }
  } catch {}
  return out;
}

function newestRollout(home) {
  const base = join(home, 'sessions');
  if (!existsSync(base)) return null;
  let best = null;
  const walk = (dir) => {
    let entries = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.jsonl')) {
        try { const m = statSync(p).mtimeMs; if (!best || m > best.m) best = { path: p, m }; } catch {}
      }
    }
  };
  walk(base);
  return best ? best.path : null;
}

async function readStateDb(home) {
  const cand = ['state_5.sqlite', 'state_4.sqlite', 'state_3.sqlite', 'state.sqlite'];
  for (const f of cand) {
    const p = join(home, f);
    if (!existsSync(p)) continue;
    try {
      const mod = await import('node:sqlite');
      const db = new mod.DatabaseSync(p, { readOnly: true });
      const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name);
      const out = { file: p, tables };
      for (const t of ['threads', 'thread', 'sessions', 'conversations']) {
        if (!tables.includes(t)) continue;
        try {
          const cols = db.prepare(`PRAGMA table_info(${t})`).all().map(r => r.name);
          const hasModel = cols.some(c => /model|effort|provider|service_tier/i.test(c));
          if (hasModel) {
            const rows = db.prepare(`SELECT * FROM ${t} ORDER BY rowid DESC LIMIT 3`).all();
            out[t] = rows.map(r => { const o = {}; for (const [k, v] of Object.entries(r)) if (/^(id|name|model|reasoning_effort|effort|provider|service_tier|updated_at|created_at)$/i.test(k)) o[k] = v; return o; });
          }
        } catch {}
      }
      db.close();
      return out;
    } catch (e) { return { file: p, error: String(e).slice(0, 120) }; }
  }
  return null;
}

export async function inspectCodexHome(home = process.env.CODEX_HOME || join(homedir(), '.codex')) {
  const out = { home, exists: existsSync(home), modelsCache: null, sessionIndex: null, stateDb: null, latestRollout: null, latest: null };
  if (!out.exists) return out;
  // models_cache.json: supported_reasoning_levels / 模型目录
  try {
    const p = join(home, 'models_cache.json');
    if (existsSync(p)) {
      const j = JSON.parse(readFileSync(p, 'utf8'));
      const arr = Array.isArray(j) ? j : (j.models || j.data || Object.values(j));
      out.modelsCache = arr.map(m => ({ slug: m.slug || m.id || m.model, reasoning: m.supported_reasoning_levels || m.reasoning_efforts || m.efforts || null }))
        .filter(m => m.slug).slice(0, 40);
    }
  } catch (e) { out.modelsCache = { error: String(e).slice(0, 100) }; }
  // session_index.jsonl: 最新 turn 的模型与 effort
  try {
    const p = join(home, 'session_index.jsonl');
    if (existsSync(p)) { const rows = readJsonl(p, 500); out.sessionIndex = rows.slice(-5); }
  } catch {}
  // state_5.sqlite: 线程的 model / effort / provider
  out.stateDb = await readStateDb(home);
  // 最新 rollout JSONL：找 model / reasoning_effort / rate_limits
  try {
    const p = newestRollout(home);
    if (p) {
      out.latestRollout = p;
      const rows = readJsonl(p, 5000);
      let model = null, effort = null, tier = null, rate = null, provenance = null;
      for (const r of rows) {
        const s = JSON.stringify(r);
        const mm = s.match(/"model"\s*:\s*"([^"]+)"/); if (mm && !model) model = mm[1];
        const em = s.match(/"(?:reasoning_effort|effort)"\s*:\s*"([^"]+)"/); if (em) effort = em[1];
        if (/"service_tier"/.test(s)) { const tm = s.match(/"service_tier"\s*:\s*"([^"]+)"/); if (tm) tier = tm[1]; }
        if (/rate_limits/.test(s)) { const rm = s.match(/"rate_limits"\s*:\s*(\{[^{}]*\})/); if (rm) rate = rm[1]; }
        if (/base_instructions/.test(s) && /provenance/.test(s)) { const pm = s.match(/"provenance"\s*:\s*"([^"]+)"/); if (pm) provenance = pm[1]; }
      }
      out.latest = { model, effort, serviceTier: tier, rateLimits: rate, baseInstructionsProvenance: provenance, lines: rows.length };
    }
  } catch (e) { out.latest = { error: String(e).slice(0, 100) }; }
  return out;
}

const argv = process.argv.slice(2);
function arg(name, def) { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : def; }
const directArg = process.argv[1] || '';
if (directArg.endsWith('codex_oracle.mjs')) {
  inspectCodexHome(arg('dir', process.env.CODEX_HOME || join(homedir(), '.codex'))).then(o => {
    if (argv.includes('--json')) { console.log(JSON.stringify(o, null, 2)); process.exit(0); }
    console.log('CODEX_HOME:', o.home, '| exists:', o.exists);
    if (o.latest) console.log('latest rollout:', o.latestRollout, '\n  ', JSON.stringify(o.latest));
    if (o.modelsCache && Array.isArray(o.modelsCache)) console.log('models_cache:', o.modelsCache.length, 'models', JSON.stringify(o.modelsCache.slice(0, 5)));
    if (o.stateDb) console.log('stateDb:', JSON.stringify(o.stateDb).slice(0, 500));
    if (o.sessionIndex) console.log('session_index tail:', JSON.stringify(o.sessionIndex.slice(-2)).slice(0, 400));
  }).catch(e => { console.error('oracle error:', e); process.exit(2); });
}
