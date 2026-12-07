// fsd-release por processo: plan, prepare, publish, rollback e audit, num repositório git de verdade e um gh falso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { world, gitRepo, PR, GREEN, json, TEAM, exe } from '../setup/cmd-world.mjs';
const AUTHOR = json(join(TEAM, 'agents.json')).author,
  is = (r, code, re) => {
    assert.equal(r.status, code, r.stdout + r.stderr);
    if (re) {
      assert.match(r.stdout, re);
    }
    return r;
  };
function rel({ version = '0.0.0', gh = 'echo https://gh/pr/7', subject = 'feat: nova coisa' } = {}) {
  const g = gitRepo(),
    x = world({ agent: 'kevin', runner: '' }),
    w = (f, t) => writeFileSync(join(g.repo, f), t);
  w('package.json', JSON.stringify({ name: 'fsd', version, files: ['x.js'] }, null, 2) + '\n');
  w('x.js', '1');
  w(
    'package-lock.json',
    JSON.stringify({
      name: 'fsd',
      version,
      lockfileVersion: 3,
      requires: true,
      packages: { '': { name: 'fsd', version } },
    }),
  );
  w(
    'CHANGELOG.md',
    '# Changelog\n\n## [Unreleased]\n\n### Added\n\n- Nova coisa.\n\n[Unreleased]: https://github.com/o/r/commits/develop\n',
  );
  g.g(g.repo, 'add', '-A');
  g.g(g.repo, 'commit', '-q', '-m', subject);
  g.g(g.repo, 'push', '-q', 'origin', 'develop', 'develop:main');
  exe(join(x.st, 'gh'), `echo "$*" >> ${x.st}/gh.log\n${gh}`);
  return {
    g,
    x,
    run: (a, env = {}) =>
      x.run('fsd-release', a, {
        FSD_REPO: g.repo,
        FSD_GH: join(x.st, 'gh'),
        GIT_AUTHOR_NAME: 't',
        GIT_AUTHOR_EMAIL: 't@t',
        GIT_COMMITTER_NAME: 't',
        GIT_COMMITTER_EMAIL: 't@t',
        ...env,
      }),
    log: () => readFileSync(join(x.st, 'gh.log'), 'utf8'),
  };
}
test('plan and prepare: the next version, json, dry, the branch and the PR; a gh that refuses; nothing to launch', () => {
  let r = rel();
  is(r.run(['plan']), 0, /próxima versão: v\d+\.\d+\.\d+ .*primeira release/);
  const v = JSON.parse(is(r.run(['plan', '--json']), 0).stdout).version;
  is(r.run(['prepare', '--dry']), 0, new RegExp(`\\[dry\\] branch release/v${v}`));
  is(r.run(['prepare']), 0, /https:\/\/gh\/pr\/7/);
  assert.match(r.g.g(r.g.repo, 'ls-remote', 'origin', `release/v${v}`), /release/);
  assert.match(readFileSync(join(r.g.repo, 'CHANGELOG.md'), 'utf8'), new RegExp(`## \\[${v}\\]`));
  assert.match(r.log(), new RegExp(`--reviewer ${AUTHOR}`));
  r = rel({ gh: 'echo recusado >&2; exit 1' });
  is(r.run(['prepare']), 4, /PR falhou: recusado/);
  r = rel();
  r.g.g(r.g.repo, 'tag', 'v1.0.0', 'develop');
  is(r.run(['plan']), 0, /nada a lançar desde v1\.0\.0/);
  is(r.run(['prepare']), 1, /nada a lançar/);
  is(r.run([]), 2);
  is(r.run(['plan'], { FSD_RELEASE_REF: 'nada' }), 1);
});
const key = (d) => {
    spawnSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', 'release@fsd', '-f', join(d, 'key')]);
    return join(d, 'key');
  },
  noSsh = spawnSync('ssh-keygen', ['-?']).error ? 'sem ssh-keygen' : false;
test(
  'publish: the gate, the dry run, the missing key, and the whole publication with tag, assets and audit',
  { skip: noSsh },
  () => {
    const r = rel({ version: '1.0.0' }),
      main = r.g.g(r.g.repo, 'rev-parse', 'origin/main');
    const pr = (o = {}) =>
      r.x.put(
        'pr.json',
        PR(7, 'kevin', {
          baseRefName: 'main',
          headRefName: 'release/v1.0.0',
          headRefOid: 'a'.repeat(40),
          statusCheckRollup: GREEN,
          reviews: [{ state: 'APPROVED', author: { login: AUTHOR }, commit: { oid: 'a'.repeat(40) } }],
          ...o,
        }),
      );
    const env = (o) => ({ FSD_RELEASE_FIXTURE: pr(o) });
    writeFileSync(join(r.g.repo, 'CHANGELOG.md'), '# C\n\n## [1.0.0] - 2026-11-25\n\n- Nova.\n');
    r.g.g(r.g.repo, 'commit', '-qam', 'chore: c');
    r.g.g(r.g.repo, 'push', '-q', 'origin', 'develop:main');
    const sha = r.g.g(r.g.repo, 'rev-parse', 'HEAD');
    assert.notEqual(sha, main);
    is(r.run(['publish']), 2);
    is(r.run(['publish', '7'], env({ reviews: [] })), 1, /não pode ser publicado: .*aprovação do autor/);
    is(r.run(['publish', '7', '--dry'], env()), 0, /\[dry\] gh pr merge 7[\s\S]*gh release create v1\.0\.0/);
    is(r.run(['publish', '7'], env()), 2, /sem FSD_RELEASE_SIGNING_KEY/);
    exe(
      join(r.x.st, 'gh'),
      `echo "$*" >> ${r.x.st}/gh.log\ncase "$1 $2" in "pr view") echo '{"mergeCommit":{"oid":"${sha}"}}';; "release create") for f in "$@"; do test -e "$f" && cp "$f" ${r.x.st}/ ; done; true;; esac`,
    );
    const signing = { FSD_RELEASE_SIGNING_KEY: key(r.x.st) };
    is(r.run(['publish', '7'], { ...env(), ...signing }), 0, /v1\.0\.0 publicado/);
    assert.ok(existsSync(join(r.x.st, 'SHA256SUMS')));
    assert.match(r.g.g(r.g.repo, 'ls-remote', 'origin', 'v1.0.0'), /refs\/tags/);
    is(r.run(['audit', 'verify']), 0, /auditoria íntegra \(1 entrada/);
    const auditFile = join(r.x.st, 'releases.jsonl');
    writeFileSync(auditFile, readFileSync(auditFile, 'utf8').replace('v1.0.0', 'v9.9.9'));
    is(r.run(['audit', 'verify']), 1, /ADULTERADA na linha 1: a última entrada não confere com a cabeça/);
    is(r.run(['audit']), 2);
    const f = rel({ version: '1.0.0', gh: 'echo negado >&2; exit 1' });
    assert.notEqual(f.run(['publish', '7'], { FSD_RELEASE_FIXTURE: pr(), ...signing }).status, 0);
  },
);
test('rollback: wrong use, dry, done, refused', () => {
  const r = rel({ gh: 'case "$2" in view) echo "notas velhas";; esac' });
  is(r.run(['rollback', 'v1.0.0']), 2);
  is(r.run(['rollback', 'v1.0.0', 'v1.0.1', '--dry']), 0, /\[dry\] gh release edit v1\.0\.0 --prerelease/);
  is(r.run(['rollback', 'v1.0.0', 'v1.0.1']), 0, /marcado como substituído por v1\.0\.1/);
  assert.match(r.log(), /Superseded by v1\.0\.1[\s\S]*notas velhas/);
  is(rel({ gh: 'echo não >&2; exit 1' }).run(['rollback', 'v1.0.0', 'v1.0.1']), 4, /não/);
});
