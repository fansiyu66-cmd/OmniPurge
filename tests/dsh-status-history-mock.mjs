// Exercise the registered desktop projection and badge, without any agent events or model calls.
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { apply } from '../src/adapters/dsh-desktop/index.js';

function session(t) {
  const previous = process.env.DSH_HOME;
  const home = mkdtempSync(join(tmpdir(), 'badge-test-'));
  const cleanup = [];
  process.env.DSH_HOME = home;
  t.after(() => {
    try { for (const fn of cleanup.reverse()) fn(); }
    finally {
      if (previous === undefined) delete process.env.DSH_HOME;
      else process.env.DSH_HOME = previous;
      rmSync(home, { recursive: true, force: true });
    }
  });
  let projection;
  apply({
    get: key => key === 'sessionProjections' ? { register(def) { projection = def; } } : undefined,
    effect(fn) { const dispose = fn(); if (typeof dispose === 'function') cleanup.push(dispose); },
    on() { return () => {}; }
  }, { enabled: true, autoRetry: false });
  assert.equal(projection.key, 'omni-purge-judge');
  let state = projection.init({});
  const send = (type, data) => { state = projection.apply(state, { type, data }); };
  return {
    begin: () => send('user/message', { message: { content: '请给出红绿蓝三种颜色的十六进制值' } }),
    answer: (content, fields = {}, envelope = {}) => send('assistant/message', { ...envelope, message: { content, ...fields } }),
    view: () => projection.wire.view(state)
  };
}

function mountDock(t, view) {
  let client, dock, index, now = 0;
  const hooks = [];
  const window = { __ModuleLoader__: { load(m) { client = m; } }, localStorage: { getItem: () => null },
    addEventListener() {}, removeEventListener() {} };
  runInNewContext(readFileSync(new URL('../client.js', import.meta.url), 'utf8'), {
    window, document: { getElementById: () => ({}) }, Date: { now: () => now },
    setTimeout: () => 1, clearTimeout() {}, console
  }, { timeout: 1000 });
  const react = {
    useState(v) { return hooks[index++] ??= [v, () => {}]; },
    useRef(v) { return hooks[index++] ??= { current: v }; },
    useEffect(fn, deps) {
      const slot = hooks[index++] ??= {};
      if (slot.deps && deps && deps.every((dep, i) => Object.is(dep, slot.deps[i]))) return;
      slot.dispose?.();
      slot.dispose = fn();
      slot.deps = deps;
    },
    createElement: (type, props, ...children) => ({ type, props, children })
  };
  t.after(() => { for (const h of hooks) h.dispose?.(); });
  client.factory(() => react).apply({ slots: {
    inject: (_, fn) => fn(),
    register(slot, component) { if (slot.name === 'conversation.input.dock') dock = component; }
  } });
  const label = node => node?.props?.['data-omni-text'] ? node.children[0] : (node?.children || []).map(label).join('');
  return (elapsed = 0) => {
    now += elapsed;
    index = 0;
    return label(dock({ useProjection: view }));
  };
}

test('short answers stay tentative, a new turn clears the previous result', t => {
  const s = session(t);
  const show = mountDock(t, s.view);
  for (const reply of ['红色为 #ff0000。', '红色为 #ff0000，绿色为 #00ff00，蓝色为 #0000ff。']) {
    s.begin();
    assert.match(show(), /执行中/);
    s.answer(reply, { finish_reason: 'stop' });
    const text = show();
    assert.match(text, /待核对|未核验/);
    assert.equal(show(3000), text);
  }
  s.begin();
  s.answer('红色为 #ff0000。', { finish_reason: 'length' });
  assert.match(show(), /截断.*长度上限/);
  assert.match(show(3000), /截断.*长度上限/);
  s.begin();
  assert.equal(s.view().lengthLimited, false);
  assert.match(show(), /执行中/);
  s.answer('  ');
  assert.equal(show(), '空答');
  assert.equal(show(3000), '空答');
});

test('explicit limits work on message and envelope, including tool and empty messages', t => {
  const s = session(t);
  const show = mountDock(t, s.view);
  for (const fields of [{ stop_reason: 'max_tokens' }, { finishReason: 'MAX_TOKENS' },
    { stopReason: 'maxTokens' }, { incomplete_details: { reason: 'max_output_tokens' } }]) {
    s.begin();
    s.answer('红色', fields);
    assert.match(show(), /截断.*长度上限/);
  }
  s.begin();
  s.answer([{ type: 'tool_call' }]);
  assert.match(show(), /执行中/);
  s.answer([{ type: 'tool_call' }], {}, { finish_reason: 'length' });
  assert.match(show(), /截断.*长度上限/);
  s.begin();
  s.answer('', {}, { stop_reason: 'max_tokens' });
  assert.match(show(), /空答.*长度上限/);
  s.begin();
  s.answer('length 和 max_tokens 是字段值。', { finish_reason: 'stop' });
  assert.equal(s.view().lengthLimited, false);
  assert.doesNotMatch(show(), /达到长度上限/);
});
