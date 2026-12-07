// fsd-qa de ponta a ponta: com o terminal de teste de verdade (tmux num socket próprio), fora da sessão e na sessão (fsd-run-exec falso).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync, existsSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { world, gitRepo, PR, RV, issue, json, TEAM, exe } from '../setup/cmd-world.mjs';
const { STAGE: COL } = await import('./fsd-stages.mjs');
const is = (r, code, re) => {
  assert.equal(r.status, code, r.stdout + r.stderr);
  if (re) {
    assert.match(r.stdout, re);
  }
  return r;
};
const up = () => {
  const s = `qp-${process.pid}`,
    ok = spawnSync('tmux', ['-L', s, 'new-session', '-d', 'sleep 5']).status === 0;
  if (ok) {
    spawnSync('tmux', ['-L', s, 'kill-server']);
  }
  return ok;
};
const skip = spawnSync('tmux', ['-V']).status !== 0 || (!process.env.CI && !up()) ? 'sem tmux' : false;
let k = 0;
const A = 'a'.repeat(40),
  ex = json(join(TEAM, 'contracts', 'examples', 'qa', 'valid.json'));
function qa({ runner = 'session', prs, rx = 'exit 0', issues, agent = 'bob', repo } = {}) {
  const x = world({
      agent,
      runner,
      prs: prs || { 20: PR(20, 'stuart', { body: 'Closes #9' }) },
      issues: issues || { 9: issue(9) },
      board: { 9: COL.dev },
    }),
    sock = `fsd-qt-${process.pid}-${++k}`;
  exe(
    join(x.st, 'rx'),
    `echo "$*" >> ${x.st}/rx.log\ncase "$1" in run) shift 3; exec bash -c "$*";; prep) ${rx};; esac`,
  );
  const run = (a, env = {}, input) =>
    x.run('fsd-qa', a, { FSD_QA_TMUX: sock, FSD_RUN_EXEC: join(x.st, 'rx'), FSD_REPO: repo || x.st, ...env }, input);
  return {
    x,
    sock,
    run,
    q: (...a) => run(a),
    end: () => spawnSync('tmux', ['-L', sock, 'kill-server']),
    state: () => json(join(x.st, 'qa', 'state.json')),
    log: () => readFileSync(join(x.st, 'rx.log'), 'utf8'),
  };
}
test(
  'session: prep, run, wait, the first fail repeated, finish with the delivery, and the PR of another head',
  { skip },
  () => {
    const m = qa();
    try {
      is(m.q('run', '1', 'true'), 1, /nenhuma verificação em andamento/);
      is(m.q('finish'), 1, /nenhuma verificação/);
      is(
        m.q('prep', '20'),
        0,
        /PR #20 \| issue #9 \| aaaaaaa \| build ok \| 2 itens \| #9→In Review \(Mel, Bob\)\n1\. a\n2\. b\n/,
      );
      assert.match(m.log(), /^prep qa-bob-20 https:\/\/github\.com\/.* a{40}$/m);
      is(m.q('run', '1', 'echo oi; echo $?'), 2, /comando com \$\? recusado[\s\S]*fsd-qa run 1 "echo oi"/);
      for (const a of [
        ['run'],
        ['run', '9', 'x'],
        ['run', '1'],
        ['key'],
        ['verdict'],
        ['verdict', '1'],
        ['verdict', '1', 'TALVEZ'],
        ['wait', 'x'],
        ['wait', '600'],
        ['wait', '1', '2'],
        ['nada'],
        [],
      ]) {
        assert.equal(m.q(...a).status, 2, a.join());
      }
      is(m.q('wait'), 1, /nenhum item rodado/);
      is(m.q('run', 'x', 'echo cedo'), 1, /só depois do fsd-qa finish/);
      is(m.q('run', '1', 'echo um'), 0, /\[item 1\] um\nEXIT=0/);
      is(m.q('wait'), 0, /o item 1 já terminou: EXIT=0/);
      is(m.q('verdict', '1', 'FAIL', 'dois'), 0, /1ª falha guardada, ainda não vale/);
      is(m.q('verdict', '1', 'PASS'), 1, /não foi rodado/);
      is(m.q('run', '1', 'exit 2'), 0, /EXIT=2/);
      is(m.q('verdict', '1', 'PASS'), 1, /saiu com 2: PASS só com/);
      is(m.q('verdict', '1', 'PASS', 'falha de propósito'), 0, /1:PASS 2:-/);
      is(m.q('finish'), 1, /itens sem veredito: 2/);
      is(m.q('run', '2', 'sleep 17; echo fim'), 0, /TELA INTERATIVA ou comando demorado/);
      is(m.q('wait', '1'), 0, /AINDA RODANDO depois de 1s/);
      is(m.q('wait', '20'), 0, /fim\nEXIT=0/);
      is(m.q('verdict', '--all-pass'), 0, /1:PASS 2:PASS/);
      is(m.q('bug', 'quebra', 'não quebra'), 0, /bug https.*#100→Backlog.*avisados: kevin/);
      assert.match(m.x.gh().issues[100].body, /## Steps\n1\. `sleep 17; echo fim`/);
      is(m.q('bug', 'x'), 2);
      is(m.q('finish'), 1, /falta --entrega/);
      const e = m.x.put('e.json', {
        ...ex,
        card: 9,
        pr: 20,
        head: A,
        verdict: 'pass',
        acceptance: [1, 2].map((item) => ({ item, command: 'echo', exit: 0, result: 'pass' })),
      });
      m.x.setGh((s) => {
        s.prs[20].headRefOid = 'b'.repeat(40);
      });
      is(m.q('finish', '--entrega', e), 1, /o PR mudou \(bbbbbbb ≠ aaaaaaa\)/);
      m.x.setGh((s) => {
        s.prs[20].headRefOid = A;
      });
      is(m.q('finish', '--entrega', e), 0, /#20 aprovado/);
      const r = m.x.gh().prs[20].reviews[0];
      assert.equal(r.state, 'APPROVED');
      assert.match(r.body, /## Repeated items\n- Item 1: the 1st attempt failed \(exit 0[\s\S]*The result oscillated/);
      assert.equal(m.x.deliveries('qa').length, 1);
      // Depois do finish o terminal fica para a exploração (run x), fora do relatório, até o clean.
      assert.equal(m.state().published.verdict, 'pass');
      assert.doesNotMatch(m.log(), /^clean qa-bob-20$/m);
      is(m.q('finish', '--entrega', e), 1, /já publicado no aaaaaaa/);
      is(m.q('run', '1', 'echo de novo'), 1, /já publicado/);
      is(m.q('verdict', '1', 'FAIL', 'x'), 1, /já publicado/);
      is(m.q('wait', '1'), 1, /já publicado/);
      is(m.q('key', 'Enter'), 1, /já publicado/);
      is(m.q('run', 'x', 'echo explorando; exit 3'), 0, /\[exploração\] explorando\nEXIT=3/);
      is(m.q('bug', 'sai com 3', 'sai com 0', 'x'), 0, /bug https.*#101/);
      assert.match(
        m.x.gh().issues[101].body,
        /Found while exploring PR #20[\s\S]*## Steps\n1\. `echo explorando; exit 3`/,
      );
      assert.deepEqual(
        m.state().rows.map((r) => r.verdict),
        ['PASS', 'PASS'],
      );
      assert.equal(m.x.gh().prs[20].reviews.length, 1);
      is(m.q('clean'), 0, /limpo/);
      assert.equal(existsSync(join(m.x.st, 'qa', 'state.json')), false);
      assert.match(m.log(), /^clean qa-bob-20$/m);
      is(m.q('prep', '20'), 0, /JÁ VERIFICADO no aaaaaaa/);
      m.x.setGh((s) => {
        s.issues[20] = { number: 20, comments: [] };
      });
      is(m.run(['prep', '20'], { FSD_QA_REDO: '20', FSD_AUTHOR: 'dono' }), 1, /FSD_QA_REDO recusado/);
      m.x.setGh((s) => {
        s.issues[20] = {
          number: 20,
          comments: [{ author: { login: 'intruso' }, body: 'FSD_QA_REDO: verifique' }, { author: null }],
        };
      });
      is(m.run(['prep', '20'], { FSD_QA_REDO: '20', FSD_AUTHOR: 'dono' }), 1, /FSD_QA_REDO recusado/);
      m.x.setGh((s) => {
        s.issues[20] = { number: 20, comments: [{ author: { login: 'dono' }, body: 'FSD_QA_REDO: verifique' }] };
      });
      is(m.run(['prep', '20'], { FSD_QA_REDO: '20', FSD_AUTHOR: 'dono' }), 0, /decisão do autor no PR #20/);
      is(m.q('clean'), 0, /limpo/);
      is(m.q('run', '1', 'x'), 1);
    } finally {
      m.end();
    }
  },
);
test(
  'session: a confirmed fail asks for changes with the steps; a broken build; a closed terminal; refusals of prep',
  { skip },
  () => {
    const m = qa();
    try {
      m.q('prep', '20');
      for (const i of [0, 1]) {
        void i;
        m.q('run', '1', 'echo ruim; exit 1');
        m.q('verdict', '1', 'FAIL', 'bom');
      }
      m.q('verdict', '2', 'FAIL', 'não dá para rodar');
      const e = m.x.put('e.json', {
        ...ex,
        card: 9,
        pr: 20,
        head: A,
        verdict: 'fail',
        acceptance: [1, 2].map((item) => ({ item, command: 'echo', exit: 1, result: 'fail' })),
      });
      is(m.q('finish', '--entrega', e), 0, /mudanças pedidas \(itens 1,2\)/);
      const r = m.x.gh().prs[20].reviews[0];
      assert.equal(r.state, 'CHANGES_REQUESTED');
      assert.match(r.body, /## Steps to reproduce\n1\. `echo ruim; exit 1`/);
    } finally {
      m.end();
    }
    const b = qa({ rx: 'echo "tsc falhou" >&2; exit 1' });
    try {
      is(b.q('prep', '20'), 1, /BUILD FALHOU no aaaaaaa: tsc falhou/);
      const e = b.x.put('e.json', {
        ...ex,
        card: 9,
        pr: 20,
        head: A,
        verdict: 'fail',
        acceptance: [1, 2].map((item) => ({ item, command: 'npm ci', exit: 1, result: 'fail' })),
      });
      is(b.run(['finish', '--entrega', e], { FSD_DRY: '1' }), 0, /\[dry\]/);
      is(b.q('finish', '--entrega', e), 0, /mudanças pedidas \(itens 1\)/);
      // build quebrado: não há o que explorar; o finish limpa
      assert.equal(existsSync(join(b.x.st, 'qa', 'state.json')), false);
      assert.match(b.log(), /^clean qa-bob-20$/m);
    } finally {
      b.end();
    }
    const c = qa();
    try {
      c.q('prep', '20');
      c.end();
      is(c.q('run', '1', 'x'), 1, /terminal de teste fechado/);
    } finally {
      c.end();
    }
    const no = (o, re, code = 1) => {
      const n = qa(o);
      try {
        is(n.q('prep', '20'), code, re);
      } finally {
        n.end();
      }
    };
    no({ prs: { 20: PR(20, 'stuart', { state: 'MERGED' }) } }, /está MERGED/);
    no({ prs: { 20: PR(20, 'stuart', { mergeable: 'CONFLICTING', body: 'Closes #9' }) } }, /conflito/);
    no({ prs: { 20: PR(20, 'stuart') } }, /sem "Closes #<issue>"/);
    no({ issues: { 9: issue(9, { body: 'nada' }) } }, /sem itens de aceite/);
    no(
      { prs: { 20: PR(20, 'stuart', { body: 'Closes #9', reviews: [RV('bob', 'CHANGES_REQUESTED')] }) } },
      /JÁ VERIFICADO/,
      0,
    );
    assert.equal(qa().q('prep').status, 2);
  },
);
test(
  'out of the session: the worktree of the PR, npm ci and build, keys on a screen, the previous item interrupted',
  { skip },
  () => {
    const g = gitRepo();
    g.g(g.repo, 'checkout', '-q', '-b', 'pr');
    writeFileSync(
      join(g.repo, 'package.json'),
      '{"name":"s","version":"1.0.0","scripts":{"build":"test ! -e quebra"}}',
    );
    writeFileSync(
      join(g.repo, 'package-lock.json'),
      '{"name":"s","version":"1.0.0","lockfileVersion":3,"requires":true,"packages":{"":{"name":"s","version":"1.0.0"}}}',
    );
    g.g(g.repo, 'add', '-A');
    g.g(g.repo, 'commit', '-q', '-m', 'feat: x');
    const sha = g.g(g.repo, 'rev-parse', 'HEAD');
    g.g(g.repo, 'push', '-q', 'origin', 'HEAD:refs/pull/20/head');
    g.g(g.repo, 'checkout', '-q', 'develop');
    const agent = `bob`,
      Q = `/tmp/fsd-qa-${agent}`;
    rmSync(Q, { recursive: true, force: true });
    const m = qa({
      runner: '',
      repo: g.repo,
      agent,
      prs: { 20: PR(20, 'stuart', { body: 'Closes #9', headRefOid: sha }) },
    });
    try {
      is(m.q('prep', '20'), 0, new RegExp(`PR #20 \\| issue #9 \\| ${sha.slice(0, 7)} \\| build ok`));
      assert.ok(existsSync(join(Q, 'pr-20', 'package.json')));
      is(m.q('run', '1', 'echo $HOME'), 0, new RegExp(`${Q}/home\\nEXIT=0`));
      is(m.run(['run', '1', '-'], {}, 'seq 60'), 0, /\(\+\d+ linhas acima\)[\s\S]*60\nEXIT=0/);
      is(m.q('run', '2', 'read x; exit 5'), 0, /TELA INTERATIVA/);
      is(m.q('run', '2', 'read x; echo "li $x"'), 0, /item anterior encerrado com C-c/);
      is(m.q('key', '--text', 'oi'), 0);
      is(m.q('key', 'Enter'), 0, /li oi[\s\S]*EXIT=0/);
      is(m.q('run', '1', 'sleep 16; echo fim'), 0, /TELA/);
      is(m.q('wait', '30'), 0, /fim\nEXIT=0/);
      is(m.q('verdict', '--all-pass'), 0, /1:PASS 2:PASS/);
      is(m.q('finish'), 0, /#20 aprovado[\s\S]*→ exploração: fsd-qa run x/);
      assert.ok(existsSync(join(Q, 'pr-20')));
      is(m.q('run', 'x', 'echo $HOME'), 0, new RegExp(`\\[exploração\\] ${Q}/home\\nEXIT=0`));
      is(m.q('clean'), 0, /limpo/);
      assert.equal(existsSync(join(Q, 'pr-20')), false);
    } finally {
      m.end();
      rmSync(Q, { recursive: true, force: true });
    }
  },
);
test('prep shows Bob what Stuart said changed in the wizard (the "## Wizard" of the PR)', { skip }, () => {
  const body = 'Closes #9\n\n## How I verified it\nnpm test\n\n## Wizard\nEsc no passo 2 volta ao passo 1.\n';
  const m = qa({ prs: { 20: PR(20, 'stuart', { body }) } });
  try {
    is(m.q('prep', '20'), 0, /\n2\. b\nassistente \(do PR\):\nEsc no passo 2 volta ao passo 1\.\n$/);
  } finally {
    m.end();
  }
  const n = qa();
  try {
    assert.doesNotMatch(is(n.q('prep', '20'), 0).stdout, /assistente/);
  } finally {
    n.end();
  }
});
