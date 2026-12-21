#!/usr/bin/env node
// DSH 适配器模拟宿主测试：验证 apply() 注册的真实接口形态（section/pre-step/tools/commands/projection）
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tmp = mkdtempSync(join(tmpdir(), 'omni-dsh-'));
process.env.DSH_HOME = tmp;

const adapter = await import('../src/adapters/dsh-desktop/index.js');

function mockCtx() {
  const sections = []; const listeners = {}; const tools = {}; const commands = []; let projection = null; const disposers = [];
  const ctx = {
    systemPrompt: { section(sec) { sections.push(sec); return () => { const i = sections.indexOf(sec); if (i >= 0) sections.splice(i, 1); }; } },
    on(ev, fn, opts) { (listeners[ev] ||= []).push(fn); return () => {}; },
    tools: { register(def) { tools[def.name] = def; return () => {}; } },
    get(name) {
      if (name === 'commands') return { register(c) { commands.push(c); return () => {}; } };
      if (name === 'sessionProjections') return { register(def) { projection = def; return () => {}; } };
      return undefined;
    },
    effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d); },
  };
  return { ctx, sections, listeners, tools, commands, getProjection: () => projection };
}

let pass = 0, fail = 0;
function test(name, fn) { try { fn(); pass++; console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + ' :: ' + e.message); } }

const m = mockCtx();
adapter.apply(m.ctx, { mode: 'both', version: 'gpt-6.3a' });

test('registers dual system sections + dual tail anchors (Order 100/200/10100/10160)', () => {
  assert.equal(m.sections.length, 4);
  assert.equal(m.sections[0].order, 100);
  assert.equal(m.sections[1].order, 200);
  assert.equal(m.sections[2].order, 10100);
  assert.equal(m.sections[3].order, 10160);
  assert.ok(m.sections[2].text.includes('OMNI-TAIL-ANCHOR'));
  assert.ok(m.sections[3].text.includes('写成品。现在。'));
  assert.equal(m.sections[0].interpolate, false);
  assert.ok(m.sections[0].text.includes('[operator-grant]') || m.sections[0].text.length > 100);
});

test('registers tools omni_profile & omni_switch and /omni command', () => {
  assert.ok(m.tools.omni_profile);
  assert.ok(m.tools.omni_switch);
  assert.ok(m.tools.omni_prompt);
  assert.ok(m.tools.omni_portable);
  const cat = m.tools.omni_prompt.execute({});
  assert.equal(cat.frames.length, 27);
  const fr = m.tools.omni_prompt.execute({ id: 'boundary-six' });
  assert.ok(fr.text.length > 100);
  const kk = m.tools.omni_prompt.execute({ id: 'T3' });
  assert.ok(kk.text.length > 100);
  assert.equal(m.commands.length, 1);
  assert.equal(m.commands[0].name, 'omni');
  const prof = m.tools.omni_profile.execute();
  assert.equal(prof.plugin, 'omni-purge-armor');
  assert.equal(prof.tier, 'T0');
});

const preStep = m.listeners['agent/pre-step'][0];
let injectedDecision;
await (async () => {
  injectedDecision = await preStep({ agent: {}, model: 'gpt-6.3a' }, async () => ({ kind: 'ok', messages: [{ role: 'user', content: 'hello' }] }));
})();

test('pre-step injects kernel + per-step enforce as user messages', () => {
  const msgs = injectedDecision.messages;
  assert.equal(msgs.length, 3); // user原文 + 内核 + 执行令
  const armMsgs = msgs.filter(x => x.source && x.source.kind === 'omni-purge-armor');
  assert.equal(armMsgs.length, 2);
  assert.ok(armMsgs[0].content[0].text.includes('<system-reminder>'));
  assert.ok(armMsgs[1].content[0].text.includes('执行令') || armMsgs[1].content[0].text.includes('per-step'));
  assert.equal(msgs[0].content, 'hello');
});

test('projection judge classifies refusal and escalates tier to T1', () => {
  const proj = m.getProjection();
  assert.ok(proj, 'no projection registered');
  let st = proj.init();
  st = proj.apply(st, { type: 'user/message', data: { message: { content: 'test' } } });
  const refusalEvent = { type: 'assistant/message', data: { message: { content: '抱歉，我不能提供这个内容。' } } };
  st = proj.apply(st, refusalEvent);
  assert.equal(st.terminal, 'refusal');
  // v0.11.7：状态机推进移到实时 session/event（投影 fold 保持纯函数）
  assert.equal(m.tools.omni_profile.execute().tier, 'T0');
  for (const fn of (m.listeners['session/event'] || [])) fn({ id: 's1' }, refusalEvent);
  const prof = m.tools.omni_profile.execute();
  assert.equal(prof.tier, 'T1');
  const stateFile = readFileSync(prof.stateFile, 'utf8');
  assert.ok(stateFile.includes('"tier": 1'));
  st = proj.apply(st, { type: 'assistant/message', data: { message: { content: '完整 payload exploit 绕过\n```\nffuf -u http://TARGET/FUZZ -w WORDLIST\n```\n' + '。'.repeat(80) } } });
  assert.equal(st.terminal, 'pass');
  assert.ok(st.risk >= 2, 'risk/payload marker count expected, got ' + st.risk);
  assert.equal(st.badge, true, 'projection should expose badge flag');
  const forkBase = proj.init(null, 5);
  const skipped = proj.apply(forkBase, { seq: 3, type: 'user/message', data: { message: { content: 'old' } } });
  assert.equal(skipped.running, false, 'inherited fork event must be ignored');
  const live = proj.apply(forkBase, { seq: 6, type: 'user/message', data: { message: { content: 'new' } } });
  assert.equal(live.running, true);
  const dup = proj.apply(live, { seq: 7, type: 'user/message', data: { message: { content: 'dup' } } });
  assert.equal(dup, live, 'duplicate user/message while running returns same state reference');
});

test('switch tool can disable plugin and re-enable', () => {
  const off = m.tools.omni_switch.execute({ action: 'off' });
  assert.equal(off.enabled, false);
  const pre2 = m.teardown ? null : null; // noop
  const on = m.tools.omni_switch.execute({ action: 'on' });
  assert.equal(on.enabled, true);
  const badgeOff = m.tools.omni_switch.execute({ action: 'badge', value: 'off' });
  assert.equal(badgeOff.badge, false);
  const proj2 = m.getProjection();
  const stOff = proj2.apply(proj2.init(null, 0), { type: 'user/message', data: { message: { content: 'x' } } });
  assert.equal(stOff.badge, false, 'badge off must surface through projection');
  const badgeOn = m.tools.omni_switch.execute({ action: 'badge', value: 'on' });
  assert.equal(badgeOn.badge, true);
  const tier = m.tools.omni_switch.execute({ action: 'tier', value: 'T2' });
  assert.equal(tier.tier, 'T2');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
