import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { context } from './fsd-context.mjs';

// context() reads the repository's agents.json and the agents.local.json of $FSD_STATE (a temporary directory here).
const dirs = [];
const oldState = process.env.FSD_STATE;
const withLocal = (obj) => {
  const d = mkdtempSync(join(tmpdir(), 'fsd-context-'));
  dirs.push(d);
  if (obj !== undefined) {
    writeFileSync(join(d, 'agents.local.json'), typeof obj === 'string' ? obj : JSON.stringify(obj));
  }
  process.env.FSD_STATE = d;
};
afterEach(() => {
  while (dirs.length) {
    rmSync(dirs.pop(), { recursive: true, force: true });
  }
  if (oldState === undefined) {
    delete process.env.FSD_STATE;
  } else {
    process.env.FSD_STATE = oldState;
  }
});

test('without agents.local.json: agents.json applies', () => {
  withLocal();
  const c = context('no-such-agent');
  assert.ok(c.limit > 0 && c.bands.normal.urgentAt > 0);
});

test('deep merge: one field of bands in the local file does not erase the rest of bands', () => {
  withLocal();
  const base = context('no-such-agent');
  withLocal({ claude_common: { context: { bands: { normal: { urgentAt: 99 } } } } });
  const c = context('no-such-agent');
  assert.equal(c.bands.normal.urgentAt, 99);
  assert.equal(c.bands.normal.mediumAt, base.bands.normal.mediumAt);
  assert.deepEqual(c.bands.heavy, base.bands.heavy);
  assert.equal(c.limit, base.limit);
});

test('precedence: common json < common local < agent local (agents.json has no agent override to test)', () => {
  withLocal();
  const base = context('no-such-agent');
  // 2nd level: agents.<name>.context of agents.json, which is also in the repository; uses the closest real agent.
  const level2 = context('stuart');
  withLocal({
    claude_common: { context: { limit: 111111, restartAbove: 55555 } },
    agents: { stuart: { context: { restartAbove: 77777 } } },
  });
  const stuart = context('stuart');
  assert.equal(stuart.limit, 111111, 'common local wins over the json');
  assert.equal(stuart.restartAbove, 77777, 'agent local wins over common local');
  assert.equal(context('no-such-agent').restartAbove, 55555, 'without an agent entry, common local applies');
  assert.equal(stuart.marginTokens, level2.marginTokens, 'what the local file does not touch stays as in the json');
  assert.equal(base.marginTokens, level2.marginTokens);
});

test('the agent local applies only to that agent', () => {
  withLocal();
  const common = context('no-such-agent');
  const stuart = context('stuart');
  withLocal({ agents: { stuart: { context: { heavyFactor: 9 } } } });
  assert.equal(context('stuart').heavyFactor, 9);
  assert.equal(context('no-such-agent').heavyFactor, common.heavyFactor, 'another agent is not affected');
  assert.equal(context('stuart').limit, stuart.limit);
});

test('invalid JSON in agents.local.json: a clear error, not the json values', () => {
  withLocal('{ "claude_common": ');
  assert.throws(() => context('stuart'), /agents\.local\.json is invalid/);
});

test('a local file that leaves a required field invalid: configuration error naming the field', () => {
  withLocal({ claude_common: { context: { limit: 0 } } });
  assert.throws(() => context('stuart'), /context missing .*limit/);
});

test('a non-object value in the local file replaces the json one (arrays and scalars do not merge)', () => {
  withLocal({ claude_common: { context: { bands: 5 } } });
  assert.throws(() => context('stuart'), /bands\.normal\.urgentAt/);
});

test('the end of the day comes before the guard: dispatch.endOfDayAt stays mediumFree below restartAbove', async () => {
  const { readFileSync } = await import('node:fs');
  const a = JSON.parse(readFileSync(new URL('../agents.json', import.meta.url), 'utf8')),
    c = a.claude_common.context;
  assert.ok(a.dispatch.endOfDayAt <= c.restartAbove - c.mediumFree);
});
