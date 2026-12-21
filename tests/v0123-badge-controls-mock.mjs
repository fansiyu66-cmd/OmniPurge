// v0.12.3 状态条控制回归：收起/展开、4 槽位切换、localStorage 记忆、off 隐藏
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + ' :: ' + e.message); }
}

const SRC = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
const PREF_KEY = 'omni-purge:badge-prefs';

function textOf(node) {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string') return node;
  return (node.children || []).map(textOf).join('');
}

function flat(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  out.push(node);
  for (const c of (node.children || [])) if (c && typeof c === 'object') flat(c, out);
  return out;
}

function createClient() {
  let loaded;
  const win = { __ModuleLoader__: { load: (m) => { loaded = m; } } };
  const store = {};
  win.localStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; }
  };
  win.addEventListener = () => {};
  win.removeEventListener = () => {};
  const nodes = {};
  const doc = {
    getElementById: (id) => nodes[id] || null,
    createElement: () => ({ id: '', textContent: '', remove() { if (this.id) delete nodes[this.id]; } }),
    head: { appendChild: (el) => { if (el.id) nodes[el.id] = el; } }
  };
  new Function('window', 'document', SRC)(win, doc);

  let hookStore = [], hookIndex = 0, cleanups = [];
  const react = {
    useRef: (v) => {
      if (hookStore[hookIndex] === undefined) hookStore[hookIndex] = { current: v };
      return hookStore[hookIndex++];
    },
    useState: (v) => {
      if (hookStore[hookIndex] === undefined) hookStore[hookIndex] = [v, () => {}];
      return hookStore[hookIndex++];
    },
    useEffect: (fn) => {
      hookIndex++;
      const cleanup = fn();
      if (typeof cleanup === 'function') cleanups.push(cleanup);
    },
    createElement: (type, props, ...children) => ({ type, props, children })
  };
  const req = (name) => {
    if (name === 'react') return react;
    throw new Error('unexpected require ' + name);
  };
  const mod = loaded.factory(req);
  const slots = {};
  const ctx = {
    slots: {
      inject: (name, cb) => cb(),
      register: (opts, comp) => { slots[opts.name] = { opts, comp }; return () => {}; }
    }
  };
  mod.apply(ctx);

  function mount(slotName, state) {
    const entry = slots[slotName];
    assert.ok(entry, 'slot not registered: ' + slotName);
    hookStore = []; hookIndex = 0; cleanups = [];
    const tree = entry.comp({ useProjection: () => state });
    for (const c of cleanups) { try { c(); } catch (e) {} }
    return tree;
  }
  function prefs() { return JSON.parse(store[PREF_KEY] || '{}'); }
  function seedPrefs(obj) { store[PREF_KEY] = JSON.stringify(obj); }
  return { mod, slots, mount, prefs, seedPrefs };
}

const IDLE = { enabled: true, badge: true, running: false, terminal: null, risk: 0 };

test('registers four host slots with ids and order 31', () => {
  const c = createClient();
  const names = Object.keys(c.slots).sort();
  assert.deepEqual(names, [
    'conversation.input.dock',
    'conversation.input.left',
    'conversation.input.right',
    'conversation.session.header.utilities'
  ]);
  assert.equal(c.mod.name, 'omni-purge');
  for (const n of names) {
    assert.equal(c.slots[n].opts.order, 31);
    assert.ok(c.slots[n].opts.id.startsWith('omni-purge-armor:badge'), n);
  }
});

test('renders idle/running/pass/refusal and hides when disabled or badge off', () => {
  const c = createClient();
  const DOCK = 'conversation.input.dock';
  assert.ok(textOf(c.mount(DOCK, IDLE)).includes('OmniPurge 已激活'));
  assert.ok(textOf(c.mount(DOCK, { ...IDLE, running: true })).includes('执行中…'));
  assert.ok(textOf(c.mount(DOCK, { ...IDLE, terminal: 'pass', risk: 2 })).includes('✓ 通过 · 载荷x2'));
  assert.ok(textOf(c.mount(DOCK, { ...IDLE, terminal: 'refusal' })).includes('✗ 拒答'));
  assert.equal(c.mount(DOCK, { ...IDLE, enabled: false }), null);
  assert.equal(c.mount(DOCK, { ...IDLE, badge: false }), null);
});

test('click collapses to compact dot, persists, click again expands', () => {
  const c = createClient();
  const DOCK = 'conversation.input.dock';
  const fullTree = c.mount(DOCK, IDLE);
  const full = flat(fullTree).find((n) => n.props && n.props['data-state'] === 'full');
  assert.ok(full && typeof full.props.onClick === 'function');
  full.props.onClick();
  assert.equal(c.prefs().collapsed, true);
  const compactTree = c.mount(DOCK, IDLE);
  const compact = flat(compactTree).find((n) => n.props && n.props['data-state'] === 'compact');
  assert.ok(compact, 'compact state missing');
  assert.equal(textOf(compactTree), '', 'compact state should show only the dot');
  compact.props.onClick();
  assert.equal(c.prefs().collapsed, false);
  assert.ok(c.mount(DOCK, IDLE) !== null, 'expanded badge should render');
});

test('cycle button moves badge across four slots and only selected slot renders', () => {
  const c = createClient();
  const DOCK = 'conversation.input.dock';
  const LEFT = 'conversation.input.left';
  const RIGHT = 'conversation.input.right';
  const HEAD = 'conversation.session.header.utilities';
  assert.ok(c.mount(DOCK, IDLE));
  assert.equal(c.mount(LEFT, IDLE), null);
  const cycleEntry = (tree) => flat(tree).find((n) => n.props && n.props['data-omni-action'] === 'cycle-slot');
  cycleEntry(c.mount(DOCK, IDLE)).props.onClick({ stopPropagation() {} });
  assert.equal(c.prefs().slot, 'left');
  assert.equal(c.mount(DOCK, IDLE), null);
  assert.ok(c.mount(LEFT, IDLE));
  cycleEntry(c.mount(LEFT, IDLE)).props.onClick({ stopPropagation() {} });
  assert.equal(c.prefs().slot, 'right');
  assert.ok(c.mount(RIGHT, IDLE));
  cycleEntry(c.mount(RIGHT, IDLE)).props.onClick({ stopPropagation() {} });
  assert.equal(c.prefs().slot, 'header');
  assert.ok(c.mount(HEAD, IDLE));
  cycleEntry(c.mount(HEAD, IDLE)).props.onClick({ stopPropagation() {} });
  assert.equal(c.prefs().slot, 'dock');
  assert.ok(c.mount(DOCK, IDLE));
});

test('restores slot and collapsed preference from localStorage', () => {
  const c = createClient();
  c.seedPrefs({ slot: 'header', collapsed: true });
  assert.equal(c.mount('conversation.input.dock', IDLE), null);
  const tree = c.mount('conversation.session.header.utilities', IDLE);
  assert.ok(flat(tree).some((n) => n.props && n.props['data-state'] === 'compact'));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
