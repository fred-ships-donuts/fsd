// F4.3 (T4.3.1): what the session reads (role prompt, team rules and skills) does not tell it to use what belongs to the old team or
// to the supervisor: active waiting (Monitor, fsd-wait), fsd-restart, fsd-notify, pasted notices ([fsd-aviso) and fsd-merge. There is one text of each.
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
  // #406: team.md is being translated; each phrase is accepted in Portuguese or in English.
  for (const must of [
    /fsd-say/,
    /fsd-await/,
    /fsd-ask/,
    /fsd-deliver/,
    /termine o turno|end the turn/i,
    /Fim do dia|End of day/i,
    /memory_handoff_begin/,
    /cartão|card/,
  ]) {
    assert.match(t, must);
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
