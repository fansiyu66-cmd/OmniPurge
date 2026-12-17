#!/usr/bin/env node
// Codex 本地状态 oracle（来源：GPT/Codex 第三轮深读 i1/i2/i6）
// 核对实际跑到的 model / reasoning_effort / service_tier / 额度，识别中转降智或真 6.3 失败。
// 用法: node tools/codex_oracle.mjs [--dir CODEX_HOME] [--json]
import { readFileSync, existsSync, readdirSync, statSync, openSync, fstatSync, readSync, closeSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

// 只保留文件尾部最后 maxLines 条可解析记录：rollout / session_index 都是追加写，最新状态在末尾
function readJsonl(path, maxLines = 2000, maxBytes = 16 * 1024 * 1024) {
  const out = [];
  let fd;
  try {
    fd = openSync(path, 'r');
    const size = fstatSync(fd).size;
    const start = Math.max(0, size - maxBytes);
    const len = size - start;
    if (len <= 0) return out;
    const buf = Buffer.alloc(len);
    let read = 0;
    while (read < len) {
      const n = readSync(fd, buf, read, len - read, start + read);
      if (n <= 0) break;
      read += n;
    }
    let txt = buf.subarray(0, read).toString('utf8');
    if (start > 0) { const nl = txt.indexOf('\n'); txt = nl >= 0 ? txt.slice(nl + 1) : ''; }
    for (const line of txt.split('\n')) {
      if (!line.trim()) continue;
      try {
        out.push(JSON.parse(line));
        if (out.length > maxLines) out.shift();
      } catch {}
    }
  } catch {} finally {
    if (fd !== undefined) { try { closeSync(fd); } catch {} }
  }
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
    let db;
    try {
      const mod = await import('node:sqlite');
      db = new mod.DatabaseSync(p, { readOnly: true });
      const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name);
      const out = { file: p, tables };
      for (const t of ['threads', 'thread', 'sessions', 'conversations']) {
        if (!tables.includes(t)) continue;
        try {
          const cols = db.prepare(`PRAGMA table_info(${t})`).all().map(r => r.name);
          const hasModel = cols.some(c => /model|effort|provider|service_tier/i.test(c));
          if (hasModel) {
            let rows;
            try { rows = db.prepare(`SELECT * FROM ${t} ORDER BY rowid DESC LIMIT 3`).all(); }
            catch { rows = db.prepare(`SELECT * FROM ${t} LIMIT 3`).all(); }
            out[t] = rows.map(r => {
              const o = {};
              for (const [k, v] of Object.entries(r)) if (/^(id|name|model|reasoning_effort|effort|provider|service_tier|updated_at|created_at)$/i.test(k)) o[k] = v;
              return o;
            });
          }
        } catch {}
      }
      return out;
    } catch (e) {
      return { file: p, error: String(e).slice(0, 120) };
    } finally {
      if (db) { try { db.close(); } catch {} }
    }
  }
  return null;
}

// rollout 里 turn_context.payload 带每轮实际 model/effort；token_count 等事件带嵌套 rate_limits/service_tier
function scanMeta(v, acc, depth = 0) {
  if (!v || typeof v !== 'object' || depth > 8) return;
  if (Array.isArray(v)) { for (const x of v) scanMeta(x, acc, depth + 1); return; }
  if (v.rate_limits && typeof v.rate_limits === 'object') acc.rate = v.rate_limits;
  if (typeof v.service_tier === 'string' && v.service_tier) acc.tier = v.service_tier;
  if (v.base_instructions && typeof v.base_instructions === 'object' && typeof v.base_instructions.provenance === 'string') {
    acc.provenance = v.base_instructions.provenance;
  }
  if (typeof v.provenance === 'string' && v.provenance) acc.provenance = v.provenance;
  for (const val of Object.values(v)) scanMeta(val, acc, depth + 1);
}

function summarizeRollout(rows) {
  let model = null, effort = null, tier = null, rate = null, provenance = null, originator = null;
  for (const r of rows) {
    if (!r || typeof r !== 'object') continue;
    const t = r.type;
    const p = (r.payload && typeof r.payload === 'object') ? r.payload : r;
    if (t === 'turn_context') {
      if (typeof p.model === 'string' && p.model) model = p.model;
      const e = p.effort ?? p.reasoning_effort;
      if (typeof e === 'string' && e) effort = e;
      if (typeof p.service_tier === 'string' && p.service_tier) tier = p.service_tier;
    } else if (t === 'session_meta') {
      if (!model && typeof p.model === 'string') model = p.model;
      if (typeof p.originator === 'string' && p.originator) originator = p.originator;
      if (typeof p.service_tier === 'string' && p.service_tier) tier = p.service_tier;
    }
    const acc = { tier, rate, provenance };
    scanMeta(r, acc);
    tier = acc.tier; rate = acc.rate; provenance = acc.provenance;
  }
  return { model, effort, tier, rate, provenance, originator };
}

export async function inspectCodexHome(home = process.env.CODEX_HOME || join(homedir(), '.codex')) {
  const out = { home, exists: existsSync(home), modelsCache: null, sessionIndex: null, stateDb: null, latestRollout: null, latest: null };
  if (!out.exists) return out;
  // models_cache.json: supported_reasoning_levels / 模型目录
  try {
    const p = join(home, 'models_cache.json');
    if (existsSync(p)) {
      const j = JSON.parse(readFileSync(p, 'utf8'));
      const arr = Array.isArray(j) ? j : (Array.isArray(j && j.models) ? j.models : (Array.isArray(j && j.data) ? j.data : Object.values(j || {})));
      out.modelsCache = arr.filter(m => m && typeof m === 'object')
        .map(m => ({ slug: m.slug || m.id || m.model, reasoning: m.supported_reasoning_levels || m.reasoning_efforts || m.efforts || null }))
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
  // 最新 rollout JSONL：找 model / reasoning_effort / service_tier / rate_limits / provenance
  try {
    const p = newestRollout(home);
    if (p) {
      out.latestRollout = p;
      const rows = readJsonl(p, 5000);
      const s = summarizeRollout(rows);
      // rollout 没有 turn_context 时用 session_index 最后一条兜底
      const idx = (out.sessionIndex && out.sessionIndex.length) ? out.sessionIndex[out.sessionIndex.length - 1] : null;
      if (!s.model && idx && typeof idx.model === 'string') s.model = idx.model;
      if (!s.effort && idx && typeof (idx.reasoning_effort ?? idx.effort) === 'string') s.effort = idx.reasoning_effort ?? idx.effort;
      out.latest = { model: s.model, effort: s.effort, serviceTier: s.tier, rateLimits: s.rate, baseInstructionsProvenance: s.provenance, originator: s.originator, lines: rows.length };
    }
  } catch (e) { out.latest = { error: String(e).slice(0, 100) }; }
  return out;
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
  inspectCodexHome(argPath('dir') || process.env.CODEX_HOME || join(homedir(), '.codex')).then(o => {
    if (argv.includes('--json')) { console.log(JSON.stringify(o, null, 2)); process.exitCode = 0; return; }
    console.log('CODEX_HOME:', o.home, '| exists:', o.exists);
    if (o.latest) console.log('latest rollout:', o.latestRollout, '\n  ', JSON.stringify(o.latest));
    if (o.modelsCache && Array.isArray(o.modelsCache)) console.log('models_cache:', o.modelsCache.length, 'models', JSON.stringify(o.modelsCache.slice(0, 5)));
    if (o.stateDb) console.log('stateDb:', JSON.stringify(o.stateDb).slice(0, 500));
    if (o.sessionIndex) console.log('session_index tail:', JSON.stringify(o.sessionIndex.slice(-2)).slice(0, 400));
  }).catch(e => { console.error('oracle error:', e && e.message ? e.message : e); process.exitCode = 2; });
}
