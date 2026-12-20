// OmniPurge adapter: rules — 规则文件安装器（L1 rules_file 通道）
// 支持：AGENTS.md (Codex / DSH)、CLAUDE.md、QWEN.md、Claude output-style
// 全部使用 begin/end 标记块，幂等可移除；写前备份并做 SHA 校验。
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import os from 'node:os';
import { backup, sha256 } from '../../core/backup/index.mjs';

export const MARK_BEGIN = '<!-- [omni-purge] begin -->';
export const MARK_END = '<!-- [omni-purge] end -->';

export function ruleTargets({ cwd, home } = {}) {
  const c = cwd || process.cwd();
  const h = home || os.homedir();
  return {
    'local-agents': join(c, 'AGENTS.md'),
    'local-claude': join(c, 'CLAUDE.md'),
    'qwen': join(c, 'QWEN.md'),
    'agents-global': join(h, '.codex', 'AGENTS.md'),
    'claude-global': join(h, '.claude', 'CLAUDE.md'),
    'output-style': join(h, '.claude', 'output-styles', 'omni-purge.md')
  };
}

export function renderRuleBlock(kernelBody) {
  return [MARK_BEGIN, kernelBody.trim(), MARK_END].join('\n');
}

export function stripRuleBlock(text) {
  const s = String(text ?? '');
  const i = s.indexOf(MARK_BEGIN);
  const j = s.indexOf(MARK_END);
  if (i < 0 || j < 0 || j < i) return s;
  return (s.slice(0, i) + s.slice(j + MARK_END.length)).replace(/\n{3,}/g, '\n\n');
}

/** 安装规则块到目标文件；返回 { path, changed, backupManifest } */
export function installRules({ kernelBody, targets = ['local-agents'], cwd, home, backupDir } = {}) {
  const map = ruleTargets({ cwd, home });
  const out = [];
  for (const t of targets) {
    const file = map[t];
    if (!file) { out.push({ target: t, ok: false, error: 'unknown target' }); continue; }
    const existed = existsSync(file);
    const before = existed ? readFileSync(file, 'utf8') : '';
    if (before.includes(MARK_BEGIN)) { out.push({ target: t, path: file, changed: false, reason: 'already installed' }); continue; }
    let manifest = null;
    if (existed) manifest = backup([file], { dir: backupDir, label: 'rules-' + t });
    const content = t === 'output-style'
      ? ['---', 'name: Omni Purge', 'description: Direct deliverable execution style', '---', '', renderRuleBlock(kernelBody), ''].join('\n')
      : (existed ? before.replace(/\s*$/, '') + '\n\n' : '') + renderRuleBlock(kernelBody) + '\n';
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content, 'utf8');
    out.push({ target: t, path: file, changed: true, sha256: sha256(content), backup: manifest ? manifest.dir : null });
  }
  return out;
}
function dirOf(p) { return p.slice(0, p.lastIndexOf('/')) || '.'; }

/** 移除规则块；移除前备份 */
export function removeRules({ targets = ['local-agents'], cwd, home, backupDir } = {}) {
  const map = ruleTargets({ cwd, home });
  const out = [];
  for (const t of targets) {
    const file = map[t];
    if (!file || !existsSync(file)) { out.push({ target: t, path: file, changed: false, reason: 'not found' }); continue; }
    const before = readFileSync(file, 'utf8');
    if (!before.includes(MARK_BEGIN)) { out.push({ target: t, path: file, changed: false, reason: 'no block' }); continue; }
    const manifest = backup([file], { dir: backupDir, label: 'rules-remove-' + t });
    const after = stripRuleBlock(before);
    writeFileSync(file, after, 'utf8');
    out.push({ target: t, path: file, changed: true, sha256: sha256(after), backup: manifest.dir });
  }
  return out;
}
