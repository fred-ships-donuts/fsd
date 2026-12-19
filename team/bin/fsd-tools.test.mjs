// Tools with no test so far: fsd-mcp-filter, fsd-map, fsd-eval, fsd-flow, fsd-judge, fsd-mint, preflight, profile, check-paths,
// coverage, format and check-docs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, mkdirSync, symlinkSync, cpSync, utimesSync, rmSync } from 'node:fs';
import { spawnSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createServer as tcp } from 'node:net';
import { generateKeyPairSync } from 'node:crypto';
import { join } from 'node:path';
import { world, gitRepo, PR, issue, labels, tmp, exe, BIN, TEAM, SETUP, json } from '../setup/cmd-world.mjs';
const is = (r, code, re) => {
  assert.equal(r.status, code, r.stdout + r.stderr);
  if (re) {
    assert.match(r.stdout, re);
  }
  return r;
};
const node = (f, a = [], env = {}, o = {}) =>
  spawnSync(process.execPath, [f, ...a], { encoding: 'utf8', env: { ...process.env, ...env }, ...o });

test('fsd-mcp-filter: swaps the instructions only while the original is the known one; passes the rest, the exit and the signals', async () => {
  const d = tmp(),
    srv = join(d, 's.mjs');
  writeFileSync(
    srv,
    `import { createInterface } from 'node:readline'; createInterface({ input: process.stdin }).on('line', (l) => { let m; try { m = JSON.parse(l); } catch { console.log('echo ' + l); return; } if (m.method === 'end') process.exit(3); if (m.method === 'kill') process.kill(process.pid, 'SIGKILL'); console.log(JSON.stringify({ id: m.id, result: { instructions: m.text ?? 'ORIGINAL' } })); });`,
  );
  const run = (lines, env = {}) =>
      node(
        join(BIN, 'fsd-mcp-filter'),
        [process.execPath, srv],
        { FSD_STATE: d, FSD_AGENT: 'mel', ...env },
        { input: lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n' },
      ),
    short = readFileSync(join(TEAM, 'common', 'ai-memory-instructions.md'), 'utf8').trim();
  const out = (r) =>
    r.stdout
      .trim()
      .split('\n')
      .map((l) => {
        try {
          return JSON.parse(l).result.instructions;
        } catch {
          return l;
        }
      });
  assert.deepEqual(out(run(['junk', { id: 1, method: 'initialize' }, { id: 2, method: 'x' }])), [
    'echo junk',
    short,
    'ORIGINAL',
  ]);
  assert.deepEqual(out(run([{ id: 'a', method: 'server/discover' }])), [short]);
  const c = run([{ id: 1, method: 'initialize', text: 'CHANGED' }]);
  assert.deepEqual(out(c), ['CHANGED']);
  assert.match(c.stderr, /the ai-memory instructions changed/);
  assert.match(readFileSync(join(d, 'cache', 'fsd-mcp-filter.log'), 'utf8'), /mel \d+ instructions replaced/);
  assert.equal(run([{ id: 1, method: 'end' }]).status, 3);
  assert.equal(run([{ id: 1, method: 'kill' }]).status, 1);
  const no = node(join(BIN, 'fsd-mcp-filter'), ['/none'], { FSD_STATE: d });
  assert.equal(no.status, 2);
  assert.match(no.stderr, /fsd-mcp-filter: /);
  const p = spawn(process.execPath, [join(BIN, 'fsd-mcp-filter'), process.execPath, srv], {
    env: { ...process.env, FSD_STATE: d },
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  await new Promise((r) => setTimeout(r, 500));
  p.kill('SIGTERM');
  assert.equal(await new Promise((r) => p.on('exit', r)), 1);
});
// A fake fsd-map engine, with the patch points and the pinned version.
function engine(
  version = /^ARG MAP_VERSION=(\S+)/m.exec(readFileSync(join(SETUP, 'container', 'Dockerfile'), 'utf8'))[1],
) {
  const d = tmp('map-'),
    pkg = join(d, 'pkg'),
    E = join(pkg, 'node_modules', '@trailhq', 'trail-code'),
    w = (f, t) => {
      mkdirSync(join(E, f, '..'), { recursive: true });
      writeFileSync(join(E, f), t);
    };
  w('package.json', JSON.stringify({ version }));
  w('dist/claude/hooks.js', 'export async function main(event) {\n}\n');
  w('dist/claude/pre-bash.js', "export async function main(event = 'pre-bash', decide = preBash) {\n}\n");
  w('dist/context/savings.js', 'export function savingsTurnNudge(savedTokens) {\n}\n');
  w('dist/ask/ask.js', 'function renderAsk(r) {\n}\n');
  w(
    'dist/bin/trail.js',
    `const fs = require('fs'), a = process.argv.slice(2), dir = a[a.indexOf('--dir') + 1]; if (process.env.MAP_FAIL) { console.error('broke badly'); process.exit(1); } if (a[0] === 'build') { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(dir + '/INDEX.md', ''); console.log('x\\nwiring: 3 edges'); process.exit(0); } console.log('[trail] advertising'); console.log('trail ' + a[0] + ' ' + a[1] + ' in ' + dir + ' HOME=' + process.env.HOME.includes('home')); console.error(a[0] === 'callers' ? 'graft warning' : ''); process.exit(a[0] === 'skeleton' ? 5 : 0);`,
  );
  writeFileSync(join(E, 'dist', 'package.json'), '{"type":"commonjs"}');
  const g = gitRepo(),
    run = (args, env = {}, cwd = g.repo) =>
      node(join(BIN, 'fsd-map'), args, { HOME: d, FSD_MAP_HOME: join(d, 'data'), FSD_MAP_PKG: pkg, ...env }, { cwd });
  return {
    d,
    pkg,
    E,
    run,
    marks: () =>
      ['claude/hooks.js', 'claude/pre-bash.js', 'context/savings.js', 'ask/ask.js'].filter((f) =>
        readFileSync(join(E, 'dist', f), 'utf8').includes('fsd-patch'),
      ).length,
  };
}
test('fsd-map: patches once, builds at the first use, cleans the output, keeps the exit; status, engine, build and wrong use', () => {
  const m = engine();
  is(m.run(['status']), 1, /missing +silent hooks[\s\S]*not built yet/);
  const r = is(m.run(['ask', 'x']), 0);
  assert.equal(r.stdout, 'fsd-map ask x in <map> HOME=true\n');
  assert.equal(m.marks(), 4);
  is(m.run(['status']), 0, /ok +ask without learnings[\s\S]*map of this checkout: \//);
  assert.equal(m.run(['skeleton', 'f']).status, 5);
  assert.match(m.run(['callers', 'f']).stderr, /fsd-map warning/);
  is(m.run(['build']), 0, /map built \(3 edges\)/);
  is(m.run(['engine']), 0);
  for (const a of [[], ['note'], ['ASK']]) {
    assert.equal(m.run(a).status, 2);
  }
  assert.equal(m.run(['grep', 'x'], {}, tmp()).status, 2);
  const f = engine();
  assert.match(f.run(['grep', 'x'], { MAP_FAIL: '1' }).stderr, /build failed: .*broke badly/);
});
test('fsd-map: another version is reinstalled; npm that fails, code that does not fit and an old lock', () => {
  const m = engine('0.0.1'),
    good = engine(),
    npm = (b) => {
      exe(join(m.d, 'npm'), b);
      return { FSD_MAP_NPM: join(m.d, 'npm') };
    };
  let r = m.run(['ask', 'x'], npm('echo no network >&2; exit 1'));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /could not install the engine .*no network/);
  r = m.run(['ask', 'x'], npm('exit 0'));
  assert.match(r.stderr, /could not install/);
  const lock = join(m.d, 'data', '.lock');
  mkdirSync(lock, { recursive: true });
  const old = new Date(Date.now() - 700000);
  utimesSync(lock, old, old);
  is(m.run(['ask', 'x'], npm(`rm -rf ${m.E}; cp -r ${good.E} ${m.E}`)), 0);
  assert.equal(m.marks(), 4);
  assert.equal(existsSync(lock), false);
  const b = engine();
  writeFileSync(join(b.E, 'dist', 'ask', 'ask.js'), 'other code');
  r = b.run(['ask', 'x']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /does not take the patch \(dist\/ask\/ask\.js\)/);
  assert.equal(b.marks(), 0);
  is(b.run(['status']), 1, /no fit +ask without learnings/);
  is(engine().run(['status'], { FSD_MAP_PKG: '/none' }), 1, /engine not installed/);
});
test('fsd-eval: the catalog, the golden scripts of a role, a file, json and what fails', () => {
  is(node(join(BIN, 'fsd-eval'), ['catalog']), 0, /ok {4}/);
  is(node(join(BIN, 'fsd-eval'), []), 2);
  is(node(join(BIN, 'fsd-eval'), ['run', 'mel'], { FSD_STATE: tmp() }), 0, /PASS mel[\s\S]*mel: 4\/4 \(100%\)/);
  const d = tmp(),
    f = join(d, 's.json');
  writeFileSync(
    f,
    JSON.stringify({
      id: 'x',
      role: 'bob',
      setup: {
        issue: { number: 9, title: 't', body: '## Acceptance\n- a' },
        task: { kind: 'qa', n: 9 },
        messages: [{ from: 'mel', to: 'bob', text: 'hi' }],
      },
      expect: {
        delivery: 'qa',
        commands: { must: ['^never$'], mustNot: ['echo'] },
        tools: { must: ['Read'], max: { Bash: 0 } },
        messages: [{ to: 'mel' }],
        audit: ['x'],
      },
      play: [{ bash: 'echo hi' }],
    }),
  );
  const r = is(
    node(join(BIN, 'fsd-eval'), ['run', f], { FSD_STATE: d }),
    1,
    /FAIL bob +x: no valid qa delivery; missing command[\s\S]*ran a forbidden command: echo hi; missing tool Read; Bash 1× \(maximum 0\); missing message to mel[\s\S]*audit: [\s\S]*below the minimum/,
  );
  assert.ok(r);
  const j = JSON.parse(is(node(join(BIN, 'fsd-eval'), ['run', f, '--json'], { FSD_STATE: d }), 1).stdout);
  assert.equal(j.score.bob.ok, false);
  is(
    node(join(BIN, 'fsd-eval'), ['run', f, '--real'], { FSD_STATE: d, FSD_STATE_ROOT: '' }),
    1,
    /runs only in the native team/,
  );
  writeFileSync(
    f,
    JSON.stringify({
      id: 'y',
      role: 'bob',
      expect: { noDelivery: true },
      play: [{ bash: 'mkdir -p $FSD_STATE/entregas/qa && echo {} > $FSD_STATE/entregas/qa/1.json' }],
    }),
  );
  is(node(join(BIN, 'fsd-eval'), ['run', f], { FSD_STATE: d }), 1, /delivered when it should have asked first/);
  writeFileSync(f, JSON.stringify({ id: 'z', role: 'nobody' }));
  is(node(join(BIN, 'fsd-eval'), ['run', f], { FSD_STATE: d }), 1, /the session did not start/);
});
test('waitIdle: the stop of this conversation, its end, or the deadline', async () => {
  const { waitIdle, loadScenarios, score } = await import('./fsd-eval.mjs');
  const go = (states, o = {}) => {
    let i = 0,
      t = 0;
    return waitIdle({
      state: () => states[Math.min(i++, states.length - 1)],
      sid: 's',
      sleep: async () => {
        t += 10;
      },
      now: () => t,
      pollMs: 10,
      timeoutMs: 50,
      ...o,
    });
  };
  assert.equal(
    await go([null, { state: 'working' }, { state: 'idle', session_id: 'other' }, { state: 'idle', session_id: 's' }]),
    true,
  );
  assert.equal(await go([{ state: 'off', session_id: 's' }]), true);
  assert.equal(await go([{ state: 'working', session_id: 's' }]), false);
  assert.deepEqual(loadScenarios('none'), []);
  assert.deepEqual(score([]), {});
});
test('fsd-flow: the command', () => {
  is(node(join(BIN, 'fsd-flow'), ['--check']), 0, /up to date/);
  is(node(join(BIN, 'fsd-flow'), ['--print']), 0, /^```mermaid/);
  is(node(join(BIN, 'fsd-flow'), []), 2);
});
const VERDICT = {
  facts: [{ agent: 'mel', asks: 'a', why: 'b', evidence: 'c' }],
  rule: { owner: 'kevin', source: 's', text: 't' },
  verdict: { continue: { agent: 'stuart', instruction: 'go on' }, wait: [{ agent: 'mel', reason: 'r' }] },
  confidence: 'high',
  overrides_author: false,
  reserved: false,
};
test('fsd-judge: a real round with a fake claude: the verdict is commented and told; every other way goes to the author', () => {
  const mk = (claude, o = {}) => {
      const x = world({
        agent: 'kevin',
        prs: { 20: PR(20, 'stuart', { labels: [] }) },
        issues: { 9: issue(9, { labels: labels(...(o.labels || [])) }) },
      });
      x.put('leases/mel.json', {
        agent: 'mel',
        for: 'stuart',
        what: 'x',
        ref: `#${o.ref || 20}`,
        since: new Date().toISOString(),
        until: '2099-01-01T00:00:00Z',
      });
      exe(join(x.st, 'claude'), claude);
      return {
        x,
        run: (env = {}, n = String(o.ref || 20)) =>
          x.run('fsd-judge', [n], {
            FSD_JUDGE_CLAUDE: join(x.st, 'claude'),
            FSD_JUDGE_CWD: x.st,
            FSD_JUDGE_GRACE_MS: '100',
            ...env,
          }),
      };
    },
    say = (v) => `cat > /dev/null; printf '%s' '${JSON.stringify({ structured_output: v })}'`;
  let m = mk(say(VERDICT));
  is(m.run(), 0, /"confidence":"high"[\s\S]*stuart: in the outbox[\s\S]*mel: in the outbox/);
  assert.match(m.x.gh().prs[20].comments[0].body, /^\*\*Decision \(judge, /);
  assert.ok(m.x.outbox('kevin').every((t) => t.urgent));
  is(m.run(), 0, /author decision needed \(second deadlock\)/);
  const no = (claude, re, o, env) => is(mk(claude, o).run(env), 0, re);
  no(say({ ...VERDICT, confidence: 'low' }), /\(low confidence\)[\s\S]*non-binding proposal: stuart continues/);
  no(say({ ...VERDICT, overrides_author: true }), /overrides an author decision/);
  no(say({ ...VERDICT, reserved: true }), /reserved matter/);
  no(say({ ...VERDICT, rule: { ...VERDICT.rule, text: 'push to main' } }), /reserved matter/);
  no(say(VERDICT), /reserved matter/, { ref: 9, labels: ['decision'] });
  no('echo junk', /invalid JSON/);
  no('exit 3', /judge error/);
  no('sleep 5', /\(timeout\)/, {}, { FSD_JUDGE_TIMEOUT_MS: '200' });
  no(`cat >/dev/null; echo '{"is_error":true,"result":"x"}'`, /invalid JSON/);
  const i = mk(say(VERDICT), { ref: 9 });
  is(i.run(), 0);
  assert.match(i.x.gh().issues[9].comments[0].body, /Decision \(judge/);
  const self = mk(say({ ...VERDICT, verdict: { continue: { agent: 'kevin', instruction: 'do it' }, wait: [] } }));
  is(
    self.run({ FSD_JUDGE_WAITS_FILE: self.x.put('w.json', [{ agent: 'kevin', for: 'kevin', ref: '#20', what: 'x' }]) }),
    0,
    /you: continue: do it/,
  );
  is(mk(say(VERDICT)).run({ FSD_JUDGE_WAITS_FILE: '/none' }), 0);
  is(mk(say(VERDICT)).run({}, '77'), 4, /not found/);
  is(mk('').run({}, 'x'), 2);
  is(mk('').run({ FSD_AGENT: 'mel' }), 1, /only kevin/);
  is(mk('').run({ FSD_JUDGE_FIXTURE: 'x' }), 2);
  is(mk('').run({ FSD_JUDGE_META: 'x' }), 2);
  const b = mk(say(VERDICT));
  b.x.put('judge.lock', { ref: '#1', pid: process.pid });
  is(b.run(), 1, /a judge is running for #1/);
  b.x.put('judge.lock', { ref: '#1', pid: 2 ** 22 + 5 });
  is(b.run(), 0);
  assert.equal(existsSync(join(b.x.st, 'judge.lock')), false);
  const t = mk(say(VERDICT));
  is(
    t.run({ FSD_RUNNER: '', FSD_DRY: '1', FSD_JUDGE_FIXTURE: t.x.put('f', JSON.stringify(VERDICT)) }),
    0,
    /\[dry\] claude -p[\s\S]*Decision \(judge/,
  );
  is(t.run({ FSD_DRY: '1', FSD_JUDGE_FIXTURE: '/none' }), 0, /judge error/);
});
test('runSession and answerOf: signals in order, a binary that is not there, every shape of an answer', async () => {
  const J = await import('./fsd-judge.mjs');
  const r = await J.runSession({
    bin: process.execPath,
    args: ['-e', "process.on('SIGINT',()=>{});process.on('SIGTERM',()=>{});setInterval(()=>{},50)"],
    timeoutMs: 400,
    graceMs: 150,
    env: process.env,
  });
  assert.deepEqual(r.signals, ['SIGINT', 'SIGTERM', 'SIGKILL']);
  assert.equal(r.timedOut, true);
  assert.ok((await J.runSession({ bin: '/none', args: [], timeoutMs: 100 })).error);
  assert.ok((await J.runSession({ bin: 5, args: [], timeoutMs: 100 })).error);
  assert.equal(
    (await J.runSession({ bin: process.execPath, args: ['-e', 'console.log(1)'], timeoutMs: 5000, env: process.env }))
      .stdout,
    '1\n',
  );
  for (const [i, o] of [
    ['{"result":"x"}', 'x'],
    ['{"result":5}', null],
    ['{"structured_output":{"a":1}}', { a: 1 }],
    ['{"structured_output":"t","result":"y"}', 'y'],
    ['{"is_error":true}', null],
    ['text', 'text'],
    ['{"other":1}', '{"other":1}'],
    [null, ''],
  ]) {
    assert.deepEqual(J.answerOf(i), o, String(i));
  }
});
test('fsd-mint and fsd-token: the body, the cache, the answers and the silences of GitHub', async () => {
  const key = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs1', format: 'pem' }),
    d = tmp();
  mkdirSync(join(d, 'keys'));
  writeFileSync(join(d, 'keys', 'fsd-mel.pem'), key);
  let mode = 'ok',
    hits = 0;
  const srv = createServer((q, s) => {
    hits++;
    if (mode === 'hang') {
      return;
    }
    s.statusCode = mode === 'ok' ? 201 : 422;
    s.end(
      mode === 'junk'
        ? 'x'
        : JSON.stringify(
            mode === 'ok'
              ? { token: `t${hits}`, expires_at: new Date(Date.now() + 3600e3).toISOString() }
              : { message: 'not allowed' },
          ),
    );
  });
  await new Promise((r) => srv.listen(0, r));
  const run = (a, env = {}) =>
    new Promise((res) => {
      const p = spawn(process.execPath, [join(BIN, 'fsd-token'), ...a], {
        env: {
          ...process.env,
          FSD_STATE: d,
          FSD_GITHUB_API: `http://127.0.0.1:${srv.address().port}/`,
          FSD_TOKEN_TIMEOUT_MS: '500',
          ...env,
        },
      });
      let o = '',
        e = '';
      p.stdout.on('data', (b) => (o += b));
      p.stderr.on('data', (b) => (e += b));
      p.on('exit', (c) => res({ c, o, e }));
    });
  try {
    assert.deepEqual((await run(['mel'])).o, 't1\n');
    assert.equal((await run(['mel'])).o, 't1\n');
    assert.equal((await run(['mel', 'org'])).o, 't2\n');
    assert.equal((await run([], { FSD_AGENT: 'mel' })).o, 't1\n');
    writeFileSync(join(d, 'cache', 'mel.json'), '{');
    mode = 'no';
    let r = await run(['mel']);
    assert.equal(r.c, 1);
    assert.match(r.e, /GitHub 422: not allowed/);
    mode = 'junk';
    assert.equal((await run(['mel'])).c, 3);
    mode = 'hang';
    r = await run(['mel']);
    assert.equal(r.c, 3);
    assert.match(r.e, /no response in 0\.5s \(timeout\)/);
    assert.equal((await run(['mel'], { FSD_GITHUB_API: 'http://127.0.0.1:1' })).c, 3);
    assert.equal((await run(['eve'])).c, 2);
    assert.equal((await run([], { FSD_AGENT: '' })).c, 2);
    assert.notEqual((await run(['bob'])).c, 0);
  } finally {
    srv.closeAllConnections();
    srv.close();
  }
  const M = await import('./fsd-mint.mjs'),
    cfg = {
      repo: 'o/r',
      agents: { a: {} },
      tokens: { repo: { a: { x: 'read' }, w: { workflows: 'write' }, v: {} }, org: { p: 'read' } },
    };
  assert.equal(M.requestBody(cfg, 'a', 'repo'), '{"repositories":["r"],"permissions":{"x":"read"}}');
  for (const [n, s] of [
    ['w', 'repo'],
    ['v', 'repo'],
    ['z', 'repo'],
  ]) {
    assert.throws(() => M.requestBody(cfg, n, s), /without valid/);
  }
  assert.throws(() => M.requestBody({ ...cfg, repo: '' }, 'a', 'repo'), /without "repo"/);
  await assert.rejects(M.mint({ cfg, name: 'z' }), /unknown agent/);
  await assert.rejects(M.mint({ cfg, name: undefined }), /unknown agent ""/);
  await assert.rejects(M.mint({ cfg, name: 'a', scope: 'org' }), /without org_installation_id/);
  await assert.rejects(M.mint({ cfg, name: 'a' }), /without installation_id/);
});
test('the preflight: each reason it refuses a session, the CLI and the port', async () => {
  const P = await import('./fsd-session-preflight.mjs'),
    d = tmp(),
    f = join(d, 's.json'),
    w = (hooks) => {
      writeFileSync(f, JSON.stringify({ hooks }));
      return [f];
    },
    h = (...c) => [{ hooks: c.map((command) => ({ command })) }];
  assert.equal(P.hooksMissing([join(d, 'none')]).length, 6);
  assert.deepEqual(
    P.hookScriptsMissing(w({ Stop: h('node x', '/bin/sh y', '/none z', '$OTHER/x', '~/none', '${FSD_TEAM}/none') }), {
      home: d,
      team: TEAM,
    }).sort(),
    ['$OTHER/x', '/none', `${TEAM}/none`, `${d}/none`].sort(),
  );
  assert.equal(P.aiMemoryOf(w({}), d), null);
  assert.deepEqual(
    P.aiMemoryOf(w({ Stop: h('$HOME/ai-memory --data-dir ~/dd hook --server-url http://127.0.0.1:99') }), '/h'),
    { bin: '/h/ai-memory', port: 99, tokenFile: '/h/dd/auth-token' },
  );
  assert.deepEqual(P.aiMemoryOf(w({ Stop: h('x/ai-memory --auth-token t') }), '/h'), {
    bin: 'x/ai-memory',
    port: 0,
    tokenFile: null,
  });
  const s = tcp(() => {});
  await new Promise((r) => s.listen(0, r));
  assert.equal(await P.portOpen(s.address().port), true);
  const port = s.address().port;
  s.close();
  assert.equal(await P.portOpen(1), false);
  assert.equal(await P.portOpen(9, '10.255.255.1', 50), false);
  exe(join(d, 'claude'), 'echo \'{"loggedIn":true}\'');
  const why = await P.check({
    settingsFiles: w({ Stop: h(`$HOME/ai-memory --server-url http://127.0.0.1:${port}`) }),
    claude: join(d, 'claude'),
    home: d,
  });
  assert.ok(
    why.some((x) => /ai-memory not installed/.test(x)) &&
      why.some((x) => /no ai-memory token/.test(x)) &&
      why.some((x) => /ai-memory tunnel closed/.test(x)) &&
      !why.some((x) => /login/.test(x)),
  );
  exe(join(d, 'claude'), 'echo junk');
  assert.ok((await P.check({ settingsFiles: [], claude: join(d, 'claude') })).some((x) => /not logged in/.test(x)));
  is(
    node(join(BIN, 'fsd-session-preflight.mjs'), [f], { FSD_PREFLIGHT_CLAUDE: join(d, 'claude'), HOME: d }),
    1,
    /^the session does not start:\n- missing hook/,
  );
});
test('fsd-profile: first time, again, unreadable, wrong use', () => {
  const d = tmp(),
    f = join(d, '.claude.json'),
    run = (...a) => node(join(BIN, 'fsd-profile.mjs'), a);
  mkdirSync(join(d, '.claude', 'worktrees', 'a'), { recursive: true });
  is(run(f, d, '1.2'), 0, /written/);
  assert.equal(json(f).projects[join(d, '.claude', 'worktrees', 'a')].hasTrustDialogAccepted, true);
  is(run(f, d, '1.2'), 0, /current/);
  writeFileSync(f, '{');
  is(run(f, d), 1, /unreadable/);
  is(run(f), 2);
});
const IMP = ['im', 'port'].join(''),
  JN = ['jo', 'in'].join(''); // check-paths reads this file too
test('check-paths: each kind of broken reference, with file and line; a clean tree; wrong use', () => {
  const d = tmp(),
    w = (f, t) => {
      mkdirSync(join(d, f, '..'), { recursive: true });
      writeFileSync(join(d, f), t);
    },
    run = () => node(join(SETUP, 'check-paths'), ['--root', d]);
  w(
    'package.json',
    JSON.stringify({
      main: 'dist/a.js',
      bin: 'dist/b.js',
      files: ['dist', 'x', '!y'],
      scripts: { t: 'node src/z.mjs' },
    }),
  );
  w(
    'tsconfig.json',
    '{ // c\n "compilerOptions": { "outDir": "dist", "rootDir": "src", /* x */ }, "include": ["src/**/*", "other"], }',
  );
  w('src/a.ts', `${IMP} './none.js';\n${IMP} './a.js';\n`);
  w(
    'README.md',
    '# A café title `x`\n[a](none.md) [b](#a-café-title-x) [c](#absent) [d](http://x) [e](src/a.ts#L3)\n`docs/none.md` `src/a.ts` `team/<x>`\n```\n[x](y)\n```\n',
  );
  w('team/README.md', '| `fsd-none` | x |\n| `fsd-a` | y |\n');
  w('team/bin/fsd-a', `${JN}(HERE, 'fsd-b');\n${IMP} './c.mjs';\n${JN}(ROOT, 'agents.json');\n`);
  w('team/mcp.json', '{"x":"$FSD_TEAM/bin/none"}');
  w('team/setup/s', 'team/bin/none\n');
  symlinkSync('/none/x', join(d, 'loose'));
  w('team/setup/systemd/a.service', 'ExecStart=%h/.local/bin/fsd-none\n');
  w('docs/a.md', '# A\n# A\n[x](#a-1)\n');
  w('node_modules/x/README.md', '[q](none)');
  const r = is(run(), 1, /check-paths: \d+ links and paths verified, \d+ broken/);
  for (const re of [
    /loose:1: dangling symlink/,
    /README\.md:2: broken link → none\.md/,
    /README\.md:2: missing anchor → #absent/,
    /README\.md:3: missing path → docs\/none\.md/,
    /team\/bin\/fsd-a:1: missing path → team\/bin\/fsd-b/,
    /team\/bin\/fsd-a:2: missing import/,
    /team\/bin\/fsd-a:3: missing path → team\/agents\.json/,
    /team\/mcp\.json:1: missing hook\/command path/,
    /ExecStart target missing/,
    /team\/setup\/s:1: missing path/,
    /bin\.bin has no source|bin has no source/,
    /files entry missing → x/,
    /script t path missing/,
    /include path missing → other/,
    /src\/a\.ts:1: .*none/,
    /file map lists a missing file/,
  ]) {
    assert.match(r.stdout, re);
  }
  assert.doesNotMatch(r.stdout, /node_modules|#a-1|café-title/);
  w('package.json', '{');
  is(run(), 1, /cannot parse → package\.json/);
  is(node(join(SETUP, 'check-paths'), ['x']), 2);
  is(node(join(SETUP, 'check-paths')), 0, /0 broken/);
});
// A git repository with the setup script copied in and the clone's real packages (eslint, tsc, prettier).
function setupRepo(script, extra = []) {
  const g = gitRepo();
  const w = (f, t) => {
    mkdirSync(join(g.repo, f, '..'), { recursive: true });
    writeFileSync(join(g.repo, f), t);
  };
  mkdirSync(join(g.repo, 'team', 'setup'), { recursive: true });
  cpSync(join(SETUP, script), join(g.repo, 'team', 'setup', script));
  rmSync(join(g.repo, 'node_modules'), { recursive: true, force: true });
  symlinkSync(join(TEAM, '..', 'node_modules'), join(g.repo, 'node_modules'));
  for (const f of extra) {
    cpSync(join(TEAM, '..', f), join(g.repo, f));
  }
  const commit = (msg) => {
    g.g(g.repo, 'add', '-A');
    g.g(g.repo, 'commit', '-q', '-m', msg);
    return g.g(g.repo, 'rev-parse', 'HEAD');
  };
  const run = (...a) => node(join(g.repo, 'team', 'setup', script), a, {}, { cwd: g.repo });
  return { g, w, commit, run, read: (f) => readFileSync(join(g.repo, f), 'utf8') };
}

test('format: JS/TS and node executables by the shebang, only tracked files, braces; --check; wrong use', () => {
  const { w, commit, run, read } = setupRepo('format', ['.prettierrc.json']);
  w('a.mjs', 'export const f = (x) => { if (x) return 1; return 2 }\n');
  w('tool', '#!/usr/bin/env node\nif (process.argv[2]) console.log( "x" )\n');
  w('shell', '#!/bin/sh\necho   x\n');
  commit('chore: files');
  w('loose.mjs', 'export const y=1\n'); // outside git: format does not see it
  const r = is(run('--check'), 1);
  assert.match(r.stdout + r.stderr, /a\.mjs[\s\S]*tool|tool[\s\S]*a\.mjs/);
  is(run(), 0, /format: 3 file\(s\) formatted/);
  is(run('--check'), 0, /format: 3 file\(s\) formatted correctly/);
  assert.match(read('a.mjs'), /if \(x\) \{\n {4}return 1;\n {2}\}/);
  assert.match(read('tool'), /^#!\/usr\/bin\/env node\nif \(process\.argv\[2\]\) \{\n {2}console\.log\('x'\);\n\}/);
  assert.equal(read('shell'), '#!/bin/sh\necho   x\n');
  assert.equal(read('loose.mjs'), 'export const y=1\n');
  is(run('--x'), 2, /usage: format/);
});

test('check-docs: only the code a task touched after the rule, not merges nor formatting commits; JSDoc and tsc', () => {
  const { g, w, commit, run } = setupRepo('check-docs', ['eslint.config.mjs']);
  const two = 'export function old(a) {\n  return a;\n}\n\nexport function other(b) {\n  return b;\n}\n';
  const documented = [
    '/**',
    ' * Doubles a number.',
    ' *',
    ' * @param {number} n The number.',
    ' * @returns {number} Twice `n`.',
    ' */',
    'export function dbl(n) {',
    '  return n * 2;',
    '}',
    '',
  ].join('\n');
  rmSync(join(g.repo, 'eslint.config.mjs'));
  w('old.mjs', two);
  w('before.mjs', two);
  commit('chore: code from before the rule');
  g.g(g.repo, 'push', '-q', 'origin', 'develop');
  g.g(g.repo, 'switch', '-q', '-c', 'feat/x');
  w('before.mjs', two.replace('return a;', 'return a + 0;'));
  commit('chore: touched before the rule');
  is(run(), 0, /no eslint\.config\.mjs, the rule does not exist here yet/);
  cpSync(join(TEAM, '..', 'eslint.config.mjs'), join(g.repo, 'eslint.config.mjs'));
  w('a.mjs', documented);
  w('a.test.mjs', "import { test } from 'node:test';\ntest('x', () => {});\n");
  commit('feat: the rule');
  is(run(), 0, /3 file\(s\) checked, documentation up to date/);
  g.g(g.repo, 'switch', '-q', 'develop');
  w('dev.mjs', two); // work from another task, arriving through the merge
  commit('feat: other task');
  g.g(g.repo, 'switch', '-q', 'feat/x');
  g.g(g.repo, 'merge', '-q', '--no-ff', '--no-edit', 'develop');
  is(run('--base', 'feat/x~1'), 0, /documentation up to date/);
  w('old.mjs', two.replace('return a;', 'return  a;'));
  const fmt = commit('style: formatting only');
  writeFileSync(join(g.repo, '.git-blame-ignore-revs'), `# formatting\n${fmt}\n`);
  commit('chore: blame skips it');
  is(run(), 0, /documentation up to date/);
  // Touching the body of old requires old's doc, and only that one: other, in the same file, stays undocumented.
  w('old.mjs', two.replace('return a;', 'return a * 1;'));
  let r = is(run(), 1, /1 problem\(s\)/);
  assert.match(r.stdout, /^old\.mjs:1:8: Missing JSDoc comment\. \(jsdoc\/require-jsdoc\)$/m);
  assert.doesNotMatch(r.stdout, /old\.mjs:5|before\.mjs|dev\.mjs|a\.test\.mjs/);
  w('old.mjs', documented.replace('dbl', 'old') + '\nexport function other(b) {\n  return b;\n}\n');
  w('b.mjs', `${IMP} { dbl } ${['fr', 'om'].join('')} './a.mjs';\n\ndbl('x');\n`); // check-paths reads this file
  r = is(run(), 1, /b\.mjs\(3,5\): error TS2345/);
  assert.doesNotMatch(r.stdout, /old\.mjs/);
  rmSync(join(g.repo, 'b.mjs'));
  w('c.ts', 'export const sum = (a: number, b: number): number => a + b;\n');
  r = is(run(), 1);
  assert.match(r.stdout, /^c\.ts:1:\d+: Missing JSDoc comment/m);
  is(run('a.mjs'), 0, /1 file\(s\) checked/);
  is(run('--base', 'none'), 2, /none has no common base/);
  is(run('--x'), 2, /usage: check-docs/);
});

test('coverage: counts copies of a file, a file nobody loads is zero, the floor and the faults', () => {
  const g = gitRepo(),
    w = (f, t) => {
      mkdirSync(join(g.repo, f, '..'), { recursive: true });
      writeFileSync(join(g.repo, f), t);
    };
  for (const f of ['coverage', 'test-env.mjs']) {
    mkdirSync(join(g.repo, 'team', 'setup'), { recursive: true });
    cpSync(join(SETUP, f), join(g.repo, 'team', 'setup', f));
  }
  symlinkSync(join(TEAM, '..', 'node_modules', 'tsx'), join(g.repo, 'node_modules', 'tsx'));
  w('package.json', '{"type":"module"}');
  w('team/bin/a.mjs', 'export const f = (x) => (x ? 1 : 2);\nexport function g() {\n  return 3;\n}\n');
  w('team/bin/loose', '#!/usr/bin/env node\nconsole.log(1);\n');
  w('team/bin/shell', '#!/bin/sh\n');
  w(
    'team/bin/a.test.mjs',
    `import { test } from 'node:test'; import { cpSync, mkdirSync, mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; test('copy', async () => { const d = mkdtempSync(tmpdir() + '/c-'); mkdirSync(d + '/team/bin', { recursive: true }); cpSync(new URL('./a.mjs', import.meta.url), d + '/team/bin/a.mjs'); const m = await import(d + '/team/bin/a.mjs'); m.f(1); m.f(0); m.g(); });\n`,
  );
  g.g(g.repo, 'add', '-A');
  const run = (...a) =>
    node(
      join(g.repo, 'team', 'setup', 'coverage'),
      [...a, '--', 'team/bin/a.test.mjs'],
      { NODE_TEST_CONTEXT: undefined },
      { cwd: g.repo },
    );
  const r = run('--list', '--min', '0', '0', '0');
  is(r, 0, / 100\.0 +100\.0 +100\.0 {2}team\/bin\/a\.mjs/);
  assert.match(r.stdout, / 0\.0 +0\.0 +0\.0 {2}team\/bin\/loose {2}\(no test loads it\)/);
  assert.doesNotMatch(r.stdout, /shell/);
  is(run(), 1, /below/);
  w('team/bin/a.test.mjs', "import { test } from 'node:test'; test('x', () => { throw new Error('q'); });");
  is(run('--min', '0', '0', '0'), 1, /tests failed/);
  for (const a of [['--min', '1'], ['--min', '1', '2', 'x'], ['--x'], ['--min', '1', '2', '300']]) {
    is(run(...a), 2, /usage: coverage/);
  }
});
