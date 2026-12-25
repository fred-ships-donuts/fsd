// The tests leave nothing in the temporary folder of the machine (team/setup/test-env.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const ENV = new URL('../setup/test-env.mjs', import.meta.url).href;

function world(body) {
  const w = mkdtempSync(join(tmpdir(), 'te-')),
    machine = join(w, 'machine'),
    file = join(w, 'leak.test.mjs');
  mkdirSync(machine);
  writeFileSync(
    file,
    `import { test } from 'node:test'; import { mkdtempSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os';
test('leaks', async () => { const d = mkdtempSync(tmpdir() + '/leak-'); writeFileSync(d + '/f', 'x'); writeFileSync(${JSON.stringify(join(w, 'where'))}, d); ${body} });\n`,
  );
  const env = { ...process.env, TMPDIR: machine };
  delete env.NODE_TEST_CONTEXT;
  const left = () => readdirSync(machine).filter((f) => !f.startsWith('tsx-')); // the cache of tsx stays
  return { where: join(w, 'where'), left, args: ['--import', ENV, '--test', file], env };
}

test('test-env: what a test leaves in the temporary folder is removed, passed or failed', () => {
  for (const [body, code] of [
    ['', 0],
    ["throw new Error('q');", 1],
  ]) {
    const w = world(body);
    const r = spawnSync(process.execPath, w.args, { env: w.env, encoding: 'utf8' });
    assert.equal(r.status, code, r.stdout + r.stderr);
    assert.ok(existsSync(w.where), 'the test ran');
    assert.deepEqual(w.left(), []);
  }
});

test('test-env: an interrupted run is removed too', async () => {
  for (const signal of ['SIGINT', 'SIGTERM']) {
    const w = world('await new Promise((r) => setTimeout(r, 60_000));');
    const p = spawn(process.execPath, w.args, { env: w.env, stdio: 'ignore' });
    const ended = new Promise((r) => p.on('exit', r));
    for (let i = 0; i < 200 && !existsSync(w.where); i++) {
      await sleep(50);
    }
    assert.ok(existsSync(w.where), 'the test ran');
    p.kill(signal);
    await ended;
    assert.deepEqual(w.left(), [], signal);
  }
});
