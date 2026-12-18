import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  existsSync,
  mkdirSync,
  chmodSync,
  utimesSync,
} from 'node:fs';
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
// Fake GitHub and board, own state; the command is the real one, run as a process.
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

const session = (x, tokens, name = 's') => {
  const d = join(x.st, '.claude', 'projects', 'p');
  mkdirSync(d, { recursive: true });
  writeFileSync(
    join(d, `${name}.jsonl`),
    JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: tokens } } }) + '\n',
  );
};
const asked = (x, a = 'stuart') => json(join(x.st, 'session-state', `${a}.restart`));
test('above restartAbove it asks for a new conversation; up to it, it goes on; unknown context asks', () => {
  const x = world();
  session(x, 150000);
  const r = x.run('fsd-restart', []);
  assert.match(r.stdout, /context 150k ≤ 150k, no restart/);
  assert.equal(asked(x), undefined);
  session(x, 150001);
  assert.match(
    x.run('fsd-restart', ['--dry-run']).stdout,
    /\[dry\] would ask a new conversation for stuart \(context 150k\)/,
  );
  assert.equal(asked(x), undefined);
  assert.match(x.run('fsd-restart', []).stdout, /new conversation asked for stuart/);
  assert.equal(asked(x).ctx, 150001);
  const u = world({ agent: 'mel' });
  assert.match(u.run('fsd-restart', []).stdout, /asked for mel/);
  assert.equal(asked(u, 'mel').ctx, 0);
});
test('the newest transcript counts; PAUSE, outside a role, wrong use, broken config', () => {
  const x = world();
  session(x, 10, 'newer');
  session(x, 999999, 'older');
  const old = new Date(1e12);
  utimesSync(join(x.st, '.claude', 'projects', 'p', 'older.jsonl'), old, old);
  writeFileSync(join(x.st, '.claude', 'projects', 'loose'), '');
  assert.match(x.run('fsd-restart', []).stdout, /no restart/);
  writeFileSync(join(x.st, 'PAUSE'), '');
  assert.match(x.run('fsd-restart', []).stdout, /^fsd-restart: team in PAUSE/);
  assert.match(x.run('fsd-restart', [], { FSD_DRY: '1' }).stdout, /^\[dry\]/);
  assert.equal(asked(x), undefined);
  assert.equal(x.run('fsd-restart', [], { FSD_AGENT: '' }).status, 1);
  assert.equal(x.run('fsd-restart', ['x']).status, 2);
  const b = world();
  writeFileSync(join(b.st, 'agents.local.json'), '{');
  assert.equal(b.run('fsd-restart', []).status, 2);
});
