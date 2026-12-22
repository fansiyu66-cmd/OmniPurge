// v0.11.6 状态条：package 暴露 ./client、dsh.client 注入、client.js 读取投影
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

let pass = 0, fail = 0;
function test(name, fn) { try { fn(); pass++; console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + ' :: ' + e.message); } }

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const clientPath = new URL('../client.js', import.meta.url);

test('package exposes ./client and dsh.client web contribution', () => {
  assert.equal(pkg.exports['./client'], './client.js');
  assert.equal(pkg.exports['./client.js'], './client.js');
  assert.ok(pkg.files.includes('client.js'));
  assert.equal(pkg.dsh.client.platform, 'web');
  assert.deepEqual(pkg.dsh.client.inject, ['@deepseek-ai/dsh-client-ui-conversation']);
  assert.ok(/状态条/.test(pkg.dsh.permissions));
});

test('client.js registers conversation.input.dock and reads omni-purge-judge projection', () => {
  assert.ok(existsSync(clientPath));
  const c = readFileSync(clientPath, 'utf8');
  assert.ok(c.includes('id: "omni-purge"'));
  assert.ok(!c.includes('id: "omni-purge-armor"'));
  assert.equal(pkg.name, 'omni-purge');
  assert.ok(c.includes('conversation.input.dock'));
  assert.ok(c.includes('omni-purge-judge'));
  assert.ok(c.includes('OmniPurge 已启用'));
  assert.ok(c.includes('执行中…'));
  assert.ok(c.includes('达到长度上限'));
  assert.ok(c.includes('内容未核验'));
  assert.ok(!c.includes('✓ 通过'));
  assert.ok(c.includes('data-plugin'));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
