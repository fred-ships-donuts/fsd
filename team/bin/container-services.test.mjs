// The container only declares services that exist: each [program] calls a verb of fsd-svc, and the tmux watch and cleanup do not come back
// (for months they showed as RUNNING without ever running: the file they called did not exist).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const BIN = dirname(fileURLToPath(import.meta.url)),
  D = readFileSync(join(BIN, '..', 'setup', 'container', 'Dockerfile'), 'utf8');
test('every service of the container is a verb of fsd-svc, and the watch and cleanup loops are gone', () => {
  const progs = [...D.matchAll(/^command=\/usr\/local\/bin\/fsd-svc (\S+)$/gm)].map((m) => m[1]);
  assert.ok(progs.length >= 5);
  const svc = D.slice(D.indexOf('# fsd-svc '), D.indexOf('# ── fsd-links'));
  const verbs = [...svc.matchAll(/^ {2}([a-z|]+)\)$/gm)].flatMap((m) => m[1].split('|'));
  for (const p of progs) {
    assert.ok(verbs.includes(p), p);
  }
  for (const gone of ['watch', 'cleanup']) {
    assert.ok(!progs.includes(gone));
    assert.ok(!verbs.includes(gone));
  }
  assert.deepEqual([...D.matchAll(/^\[program:(\S+)\]$/gm)].length, progs.length);
});
test('every team command the services run exists', () => {
  for (const m of D.matchAll(/\$T\/bin\/(fsd-[a-z-]+)/g)) {
    assert.ok(existsSync(join(BIN, m[1])), m[1]);
  }
});
