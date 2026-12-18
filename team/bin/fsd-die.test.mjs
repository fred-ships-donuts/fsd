// fsd-lib die: the library throws; only a process that does not handle the error exits, with the usual message and code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const BIN = dirname(fileURLToPath(import.meta.url));
const script = (body) => {
  const f = join(mkdtempSync(join(tmpdir(), 'die-')), 's.mjs');
  writeFileSync(f, `const L = await import(${JSON.stringify(join(BIN, 'fsd-lib.mjs'))});\n${body}\n`);
  return spawnSync(process.execPath, [f], {
    encoding: 'utf8',
    env: { ...process.env, FSD_STATE: mkdtempSync(join(tmpdir(), 'ds-')) },
  });
};

test('an uncaught die prints the message as it is and exits with its code', () => {
  const r = script("L.die('line 1\\nline 2', 3);");
  assert.equal(r.status, 3);
  assert.equal(r.stdout, 'line 1\nline 2\n');
  assert.equal(r.stderr, '');
  assert.equal(script("L.die('x');").status, 1);
  const a = script("await (async () => { L.die('async', 4); })();");
  assert.equal(a.status, 4);
  assert.equal(a.stdout, 'async\n');
  const p = script("Promise.resolve().then(() => L.die('solta', 5));");
  assert.equal(p.status, 5);
  assert.equal(p.stdout, 'solta\n');
  const t = script("setTimeout(() => L.die('timer', 6), 1);");
  assert.equal(t.status, 6);
  assert.equal(t.stdout, 'timer\n');
});

test('a caller can handle die: catch sees the code, finally runs, the process goes on', () => {
  const c = script(
    "try { L.die('failed', 4); } catch (e) { console.log('caught', e.code, e.message); } console.log('goes on');",
  );
  assert.equal(c.status, 0);
  assert.equal(c.stdout, 'caught 4 failed\ngoes on\n');
  const f = script("try { L.die('failed', 4); } finally { console.log('cleanup'); }");
  assert.equal(f.status, 4);
  assert.equal(f.stdout, 'cleanup\nfailed\n');
  const r = script("try { L.run('false', []); } catch (e) { console.log('run', e.code); }");
  assert.equal(r.status, 0);
  assert.equal(r.stdout, 'run 4\n');
});

test('any other error keeps the name of the command in front', () => {
  const r = script("throw new Error('bug');");
  assert.equal(r.status, 4);
  assert.equal(r.stdout, 's.mjs: bug\n');
});
