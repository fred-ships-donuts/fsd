// F4.3 (T4.3.1): o que a sessão lê (prompt do papel, regras do time e skills) não manda usar o que é do time antigo ou do supervisor:
// espera ativa (Monitor, fsd-wait), fsd-restart, fsd-notify, avisos colados ([fsd-aviso) e fsd-merge. Há um texto só de cada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEAM = join(dirname(fileURLToPath(import.meta.url)), '..');
const OLD = /fsd-restart|fsd-wait|fsd-notify|\bMonitor\b|\[fsd-aviso|fsd-merge/;
const skillsOf = (dir) =>
  existsSync(dir)
    ? readdirSync(dir)
        .map((s) => {
          const sd = join(dir, s);
          return join(sd, 'SKILL.md');
        })
        .filter(existsSync)
    : [];
const ROLES = ['kevin', 'mel', 'stuart', 'bob'];

test('every file a session-runner role reads is free of the tmux-team terms', () => {
  const files = [
    join(TEAM, 'common', 'team.md'),
    ...skillsOf(join(TEAM, 'common', 'skills')),
    ...ROLES.flatMap((r) => [
      join(TEAM, 'agents', r, 'claude', 'CLAUDE.md'),
      ...skillsOf(join(TEAM, 'agents', r, 'claude', 'skills')),
    ]),
  ];
  const bad = files.flatMap((f) =>
    readFileSync(f, 'utf8')
      .split('\n')
      .map((l, i) => [f.replace(TEAM + '/', ''), i + 1, l])
      .filter(([, , l]) => OLD.test(l)),
  );
  assert.deepEqual(
    bad.map(([f, n, l]) => `${f}:${n}: ${l.slice(0, 100)}`),
    [],
  );
});

test('the session rules say how to talk, wait, deliver, end the turn and close the day', () => {
  const t = readFileSync(join(TEAM, 'common', 'team.md'), 'utf8');
  for (const must of [
    'fsd-diga',
    'fsd-espera',
    'fsd-duvida',
    'fsd-entrega',
    'termine o turno',
    'Fim do dia',
    'memory_handoff_begin',
    'cartão',
  ]) {
    assert.ok(t.includes(must), must);
  }
  for (const r of ROLES) {
    assert.ok(readFileSync(join(TEAM, 'agents', r, 'claude', 'CLAUDE.md'), 'utf8').length > 200, r);
  }
});

test('there is one text of each: no .session.md left, and the profile of a role is built from them', () => {
  const walk = (d) =>
    readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)],
    );
  assert.deepEqual(
    walk(TEAM).filter((f) => /\.session\.md$/.test(f)),
    [],
  );
  const u = readFileSync(join(TEAM, 'setup', 'container', 'fsd-users'), 'utf8');
  assert.match(u, /common\/team\.md/);
  assert.match(u, /cat "\$src\/CLAUDE\.md"/);
  assert.doesNotMatch(u, /session\.md/);
});
