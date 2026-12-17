import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, existsSync, mkdirSync, chmodSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const BIN = dirname(fileURLToPath(import.meta.url)),
  SETUP = join(BIN, '..', 'setup');
const json = (f, d) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'));
  } catch {
    return d;
  }
};
const { STAGE: COL } = await import('./fsd-stages.mjs');
// GitHub e quadro falsos, estado próprio; o comando é o de verdade, por processo.
function world({ issues = {}, prs = {}, board = {}, agent = 'stuart', gh } = {}) {
  const st = mkdtempSync(join(tmpdir(), 'cmd-'));
  writeFileSync(join(st, 'gh.json'), JSON.stringify({ issues, prs }));
  writeFileSync(join(st, 'board.json'), JSON.stringify(board));
  if (gh) {
    writeFileSync(join(st, 'gh'), `#!/bin/sh\n${gh}\nexec node ${join(SETUP, 'fake-gh')} "$@"\n`, { mode: 0o755 });
  }
  const base = {
    ...process.env,
    HOME: st,
    FSD_STATE: st,
    FSD_GH: gh ? join(st, 'gh') : join(SETUP, 'fake-gh'),
    FAKE_GH_STATE: join(st, 'gh.json'),
    FSD_BOARD_FAKE: join(st, 'board.json'),
    FSD_AGENT: agent,
    FSD_RUNNER: 'session',
    FSD_STATE_ROOT: '',
    FSD_SESSION_VIA: '',
    FSD_DRY: '',
    CLAUDE_CONFIG_DIR: '',
    FSD_REPO: st,
  };
  const run = (cmd, args, env = {}, input) =>
    spawnSync(join(BIN, cmd), args, { encoding: 'utf8', input, env: { ...base, ...env } });
  const outbox = (a) => {
    try {
      return readdirSync(join(st, 'outbox', a))
        .sort()
        .map((f) => json(join(st, 'outbox', a, f)));
    } catch {
      return [];
    }
  };
  const notices = () => {
    try {
      return readdirSync(join(st, 'dispatch', 'notices'))
        .sort()
        .map((f) => json(join(st, 'dispatch', 'notices', f)));
    } catch {
      return [];
    }
  };
  return {
    st,
    base,
    run,
    outbox,
    notices,
    lease: (a) => json(join(st, 'leases', `${a}.json`)),
    gh: () => json(join(st, 'gh.json')),
    col: (n) => json(join(st, 'board.json'))[n],
  };
}
const PR = (number, who, o = {}) => ({
  number,
  title: 't',
  body: '',
  state: 'OPEN',
  isDraft: false,
  baseRefName: 'develop',
  headRefName: 'b',
  headRefOid: 'h1',
  author: { login: who === 'fred' ? 'fred' : `app/fsd-${who}` },
  reviews: [],
  comments: [],
  files: [],
  diff: '',
  reviewRequests: [],
  statusCheckRollup: [],
  mergeable: 'MERGEABLE',
  mergeCommit: null,
  url: 'u',
  ...o,
});
const RV = (who, state = 'APPROVED', oid = 'h1') => ({
  id: who + state,
  author: { login: `fsd-${who}` },
  state,
  commit: { oid },
  body: 'x',
});
const issue = (number, o = {}) => ({
  number,
  title: `t${number}`,
  body: '## Acceptance\n- a',
  state: 'OPEN',
  labels: [],
  comments: [],
  ...o,
});

test('from a role: the outbox of the sender, one per colleague, never to itself', () => {
  const x = world();
  const r = x.run('fsd-notify', ['mel,fsd-bob,stuart,mel', 'oi']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'sent: mel,bob\n');
  assert.deepEqual(
    x
      .outbox('stuart')
      .map((m) => [m.to, m.text, m.quiet])
      .sort(),
    [
      ['bob', 'oi', undefined],
      ['mel', 'oi', undefined],
    ],
  );
  assert.deepEqual(x.notices(), []);
  x.run('fsd-notify', ['mel', 'calmo', '--quiet']);
  assert.equal(x.outbox('stuart').find((m) => m.text === 'calmo').quiet, true);
  assert.equal(x.run('fsd-notify', ['stuart', 'eu']).stdout, '');
});
test('from the author and from the supervisor: the queue of notices, with who sent', () => {
  const x = world({ agent: '' });
  x.run('fsd-notify', ['mel', 'a'], { FSD_RUNNER: '' });
  x.run('fsd-notify', ['kevin', 'b'], { FSD_AGENT: 'kevin', FSD_SESSION_VIA: 'sudo' });
  x.run('fsd-notify', ['bob', 'c'], { FSD_NOTIFY_FROM: 'supervisor' });
  assert.deepEqual(
    x
      .notices()
      .map((n) => [n.from, n.to, n.text])
      .sort(),
    [
      ['author', 'mel', 'a'],
      ['supervisor', 'bob', 'c'],
      ['supervisor', 'kevin', 'b'],
    ],
  );
});
test('wrong use, unknown agent, dry, text too long and a closed folder', () => {
  const x = world();
  for (const a of [[], ['mel'], ['mel', ''], ['mel', 'a', 'b']]) {
    assert.equal(x.run('fsd-notify', a).status, 2, a.join());
  }
  const u = x.run('fsd-notify', ['mel,eve', 'a']);
  assert.equal(u.status, 2);
  assert.match(u.stdout, /unknown agent: eve/);
  assert.deepEqual(x.outbox('stuart'), []);
  assert.match(x.run('fsd-notify', ['mel', 'a'], { FSD_DRY: '1' }).stdout, /\[dry\] would deliver to mel/);
  assert.deepEqual(x.outbox('stuart'), []);
  const big = x.run('fsd-notify', ['mel', 'x'.repeat(4001)]);
  assert.equal(big.status, 1);
  assert.match(big.stdout, /mel did not receive: .*longo demais/);
  mkdirSync(join(x.st, 'outbox'));
  chmodSync(join(x.st, 'outbox'), 0o500);
  const c = x.run('fsd-notify', ['mel', 'a']);
  assert.equal(c.status, 1);
  assert.match(c.stdout, /mel did not receive: EACCES/);
});
test('L.notify: quiet unless asked to wake; the summary says who was and was not told', async () => {
  const x = world();
  const code = `import * as L from '${join(BIN, 'fsd-lib.mjs')}'; console.log(L.noticeSummary(L.notify(['mel', 'bob', 'stuart', 'eve'], 'a'))); L.notify(['mel'], 'b', { wake: true }); console.log(JSON.stringify(L.notify([], 'c')), L.noticeSummary({ delivered: [], queued: ['mel'] }));`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', env: x.base });
  assert.equal(r.stdout, 'avisados: mel,bob\n{"delivered":[],"queued":[]} não avisados: mel\n', r.stderr);
  assert.deepEqual(
    x
      .outbox('stuart')
      .map((m) => [m.text, !!m.quiet])
      .sort(),
    [
      ['a', true],
      ['a', true],
      ['b', false],
    ],
  );
  const d = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
    encoding: 'utf8',
    env: { ...x.base, FSD_DRY: '1' },
  });
  assert.match(d.stdout, /\[dry\] fsd-notify mel,bob a --quiet/);
});
test('fsd-inbox: append to a colleague from a session goes by the outbox; the own box, count, valid and drain as before', () => {
  const x = world();
  assert.equal(x.run('fsd-inbox', ['append', 'mel', 'stuart', 'oi']).status, 0);
  assert.equal(x.outbox('stuart')[0].text, 'oi');
  assert.equal(existsSync(join(x.st, 'inbox', 'mel')), false);
  assert.equal(x.run('fsd-inbox', ['append', 'stuart', 'bob', 'eu']).status, 0);
  assert.equal(x.run('fsd-inbox', ['count']).stdout, '1\n');
  assert.match(x.run('fsd-inbox', ['drain']).stdout, /pendentes: 1\]\n\[.*\] bob: eu/);
  assert.equal(x.run('fsd-inbox', ['drain']).stdout, '');
  assert.equal(x.run('fsd-inbox', ['drain', 'eve']).stdout, '');
  assert.equal(x.run('fsd-inbox', ['valid', 'mel']).status, 0);
  assert.equal(x.run('fsd-inbox', ['valid', 'eve']).status, 1);
  assert.equal(x.run('fsd-inbox', ['append', 'mel']).status, 2);
  assert.equal(x.run('fsd-inbox', ['nada']).status, 2);
  const e = x.run('fsd-inbox', ['append', 'eve', 'a', 'b']);
  assert.equal(e.status, 1);
  assert.match(e.stderr, /fsd-inbox: /);
  assert.equal(x.run('fsd-inbox', ['append', 'mel', 'author', 'fora'], { FSD_AGENT: '', FSD_RUNNER: '' }).status, 0);
  assert.match(readFileSync(join(x.st, 'inbox', 'mel'), 'utf8'), /fora/);
  assert.equal(x.run('fsd-inbox', ['count'], { FSD_AGENT: 'bob' }).stdout, '0\n');
});
