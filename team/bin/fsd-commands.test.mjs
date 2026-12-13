// Comandos do time por processo, caso a caso: fsd-review, fsd-issue, fsd-arq, fsd-dev, fsd-progress, fsd-alert, fsd-admit, fsd-audit, fsd-diga…
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { world, gitRepo, PR, RV, RED, issue, labels, json, TEAM, exe } from '../setup/cmd-world.mjs';
const { STAGE: COL } = await import('./fsd-stages.mjs');
const ex = (k) => json(join(TEAM, 'contracts', 'examples', k, 'valid.json')),
  A = 'a'.repeat(40);
const is = (r, code, re) => {
  assert.equal(r.status, code, r.stdout + r.stderr);
  if (re) {
    assert.match(r.stdout, re);
  }
  return r;
};

test('fsd-review: start, diff with and without paths, read, post; refusals', () => {
  const diff =
    'diff --git a/src/a.ts b/src/a.ts\n+um\ndiff --git a/package-lock.json b/package-lock.json\n+lock\ndiff --git a/docs/b.md b/docs/b.md\n+dois\n';
  const prs = {
    20: PR(20, 'stuart', {
      body: 'Closes #9',
      files: [
        { path: 'src/a.ts', additions: 3, deletions: 1 },
        { path: 'package-lock.json', additions: 9, deletions: 9 },
      ],
      diff,
      reviews: [RV('bob', 'CHANGES_REQUESTED', A, { body: 'falta o teste' }), RV('mel', 'APPROVED', 'b'.repeat(40))],
      lineComments: [
        { path: 'src/a.ts', line: 3, user: { login: 'fsd-bob[bot]' }, body: 'aqui\n  errado' },
        { path: 'x', line: null, body: 'velho' },
        { path: 'y', line: 1, in_reply_to_id: 4, body: 'resposta' },
      ],
    }),
    21: PR(21, 'stuart', { mergeable: 'CONFLICTING' }),
    22: PR(22, 'stuart'),
  };
  const x = world({ agent: 'mel', runner: '', prs, issues: { 9: issue(9) }, board: { 9: COL.review } }),
    r = (...a) => x.run('fsd-review', a);
  is(r('start', '20'), 0, /#20 pr 20 \| head aaaaaaa \| 2 arquivos \(1 ocultos\).*\nsrc\/a\.ts \+3 -1\n$/);
  is(r('diff', '20'), 0, /um[\s\S]*dois/);
  assert.doesNotMatch(r('diff', '20').stdout, /lock/);
  is(r('diff', '20', 'package-lock.json'), 0, /lock/);
  is(r('diff', '20', 'docs/'), 0, /^diff --git a\/docs\/b\.md[\s\S]*dois\n$/);
  is(r('diff', '20', 'nada'), 0, /nenhum arquivo com esse caminho/);
  is(
    r('read', '20'),
    0,
    /## fsd-bob \(CHANGES_REQUESTED, aaaaaaa\)\nfalta o teste[\s\S]*src\/a\.ts:3 — fsd-bob: aqui errado\n$/,
  );
  is(r('read', '22'), 0, /nenhum pedido em aberto/);
  const t = x.put('t', 'tudo certo');
  is(r('post', '20', 'comment', t), 0, /#20 revisão comment publicada \(aaaaaaa\)\n/);
  is(r('post', '20', 'approve', t), 0, /revisão approve publicada/);
  is(r('post', '20', 'changes', t), 0, /revisão changes publicada.*Changes Requested/);
  is(r('post', '20', 'approve', t), 1, /rode fsd-review start 20/);
  r('start', '20');
  x.setGh((s) => {
    s.prs[20].headRefOid = 'c'.repeat(40);
  });
  is(r('post', '20', 'approve', t), 1, /commit novo \(ccccccc\)/);
  is(r('post', '22', 'approve', x.put('v', ' ')), 2, /revisão vazia/);
  for (const a of [
    ['start', '21'],
    ['post', '21', 'approve', t],
  ]) {
    is(r(...a), 1, /conflito/);
  }
  for (const a of [[], ['start'], ['start', 'x'], ['nada', '20'], ['post', '20', 'x', t], ['post', '20', 'approve']]) {
    is(r(...a), 2);
  }
  is(r('start', '99'), 1, /não encontrado/);
  const big = world({
    agent: 'mel',
    runner: '',
    prs: { 20: PR(20, 'stuart', { diff: 'diff --git a/a b/a\n' + '+l\n'.repeat(900) }) },
  });
  is(big.run('fsd-review', ['diff', '20']), 0, /… \+\d+ linhas: passe caminhos \(fsd-review diff 20 <caminho>\)/);
  const dry = world({ agent: 'mel', runner: '', prs });
  dry.run('fsd-review', ['start', '22']);
  is(dry.run('fsd-review', ['post', '22', 'changes', t], { FSD_DRY: '1' }), 0, /\[dry\] /);
  assert.ok(existsSync(join(dry.st, 'fsd-mel', 'review-22.json'))); // no TMPDIR do mundo, nunca num /tmp fixo
});
test('fsd-review in the session: the delivery must be of this PR, this head, this verdict and this role', () => {
  const x = world({ agent: 'mel', prs: { 20: PR(20, 'stuart') } });
  x.run('fsd-review', ['start', '20']);
  const t = x.put('t', 'ok'),
    post = (o) =>
      x.run('fsd-review', [
        'post',
        '20',
        'approve',
        t,
        ...(o
          ? ['--entrega', x.put('e.json', { ...ex('revisao'), card: 9, pr: 20, head: A, verdict: 'approve', ...o })]
          : []),
      ]);
  is(post(null), 1, /falta --entrega/);
  for (const bad of [{ pr: 21 }, { head: 'b'.repeat(40) }, { verdict: 'changes' }, { role: 'bob' }, { dod: {} }]) {
    is(post(bad), 1, /entrega inválida: nada foi publicado/);
  }
  assert.equal(x.gh().prs[20].reviews.length, 0);
  is(post({}), 0);
  assert.equal(x.deliveries('revisao').length, 1);
});
test('fsd-issue show: short, whole, the handoff and the decisions', () => {
  const x = world({
      issues: {
        9: issue(9, {
          body: 'l\n'.repeat(60),
          labels: labels('size:S', 'bug'),
          comments: [
            { author: { login: 'fsd-mel' }, body: '**Architect handoff**\n\n**Plan:** p' },
            { body: 'Decision (PM, 2026-11-01): sim' },
            { body: 'Decision (author, 2026-11-02): não\nmais' },
            { body: 'conversa' },
          ],
        }),
      },
    }),
    r = (...a) => x.run('fsd-issue', a);
  is(
    r('show', '9'),
    0,
    /^#9 t9 \[OPEN\] size:S,bug\n[\s\S]*… \+\d+ linhas[\s\S]*--- handoff \(fsd-mel\)[\s\S]*--- decisões\nDecision \(PM, 2026-11-01\): sim\nDecision \(author, 2026-11-02\): não\n$/,
  );
  assert.doesNotMatch(r('show', '9', '--full').stdout, /… \+/);
  is(r('show'), 2);
  is(r('show', '8'), 1, /não encontrado/);
  is(r(), 2);
  is(r('ask', '9'), 2);
});
test('fsd-issue new: sections by size, duplicates, labels, column, milestone; held in the session', () => {
  const x = world({ agent: 'kevin', runner: '', issues: { 9: issue(9, { title: 'wizard falha sempre' }) }, board: {} }),
    S = '## What\na\n## Acceptance\n- b',
    M = '## What\na\n## Why\nb\n## Acceptance\n- c\n## References\nd',
    n = (a, input) => x.run('fsd-issue', ['new', ...a], {}, input);
  is(n(['Novo defeito', '--area', 'cli', '--size', 'S', '-'], S), 0, /#100 https.*\| .*#100 → Backlog|#100→Backlog/);
  assert.deepEqual(
    x.gh().issues[100].labels.map((l) => l.name),
    ['area:cli', 'size:S'],
  );
  is(n(['Outro', '--area', 'cli', '--size', 'M', '--to', 'devReady', '--milestone', 'F1', '-'], M), 0);
  assert.equal(x.col(101), COL.devReady);
  is(n(['Outro', '--area', 'cli', '--size', 'M', '-'], S), 1, /faltam seções: Why, References/);
  is(n(['Wizard falha sempre', '--area', 'cli', '--size', 'S', '-'], S), 1, /possíveis duplicados: #9/);
  is(n(['Wizard falha sempre', '--area', 'cli', '--size', 'S', '--force', '-'], S), 0);
  for (const a of [
    [],
    ['t'],
    ['t', '--area', 'x'],
    ['t', '--area', 'x', '--size', 'Z', '-'],
    ['--area', 'x', '--size', 'S', '-'],
  ]) {
    is(n(a, S), 2);
  }
});
test('fsd-issue decide and triage: only Kevin; each decision of the contract; invalid changes nothing', () => {
  const x = world({
    agent: 'kevin',
    issues: { 9: issue(9, { labels: labels('decision', 'size:L') }) },
    board: { 9: COL.backlog },
  });
  is(x.run('fsd-issue', ['decide', '9', 'vai']), 0, /decisão registrada/);
  assert.match(x.gh().issues[9].comments[0].body, /^Decision \(PM, \d{4}-\d\d-\d\d\): vai$/);
  assert.ok(!x.gh().issues[9].labels.some((l) => l.name === 'decision'));
  is(x.run('fsd-issue', ['decide', '9']), 2);
  for (const c of [
    ['decide', '9', 'x'],
    ['triage', '9'],
  ]) {
    is(x.run('fsd-issue', c, { FSD_AGENT: 'mel' }), 1, /só o kevin/);
  }
  const t = (o) =>
    x.run('fsd-issue', ['triage', '9', '--entrega', x.put('e.json', { ...ex('triagem'), card: 9, ...o })]);
  is(x.run('fsd-issue', ['triage']), 2);
  is(x.run('fsd-issue', ['triage', '9']), 1, /falta --entrega/);
  is(t({ dod: {} }), 1, /nada mudou/);
  is(t({ card: 8 }), 1);
  is(t({}), 0, /#9 triado: aceitar \| size:S/);
  assert.deepEqual(
    x.gh().issues[9].labels.map((l) => l.name),
    ['size:S'],
  );
  assert.equal(x.col(9), COL.devReady);
  is(t({ decision: 'decisao-do-autor' }), 0, /aguardando a decisão do autor/);
  assert.match(x.gh().issues[9].comments.at(-1).body, /^Deadlock: author decision needed/);
  is(t({ decision: 'duplicado' }), 0, /fechado como duplicado/);
  is(t({ decision: 'recusar' }), 0, /recusado e fechado/);
  assert.equal(x.gh().issues[9].state, 'CLOSED');
});
test('fsd-arq: sections by size, the handoff once, the plan of the delivery, refusals', () => {
  const full = ['What to do', 'Files', 'Contracts', 'Risks', 'Out of scope', 'Verification']
      .map((h) => `**${h}:** x`)
      .join('\n'),
    mk = (o = {}, runner = '') =>
      world({
        agent: 'mel',
        runner,
        issues: { 9: issue(9, { labels: labels('size:L'), ...o }) },
        board: { 9: COL.archReady },
      });
  let x = mk();
  const pub = (body, ...a) => x.run('fsd-arq', ['publish', '9', '-', ...a], {}, body);
  is(x.run('fsd-arq', ['start', '9']), 0, /\[size:L: What to do, Files/);
  assert.equal(x.col(9), COL.arch);
  is(pub('**What to do:** x'), 1, /faltam seções: Files/);
  is(pub(full), 0, /passagem publicada/);
  assert.match(x.gh().issues[9].comments[0].body, /^\*\*Architect handoff\*\*\n\n/);
  assert.equal(x.col(9), COL.devReady);
  is(pub(full), 1, /já tem Architect handoff/);
  is(pub(`**Architect handoff**\n${full}`, '--again'), 0);
  x = mk({ labels: labels('size:M'), body: 'sem', state: 'CLOSED' });
  is(x.run('fsd-arq', ['start', '9']), 0, /\[CLOSED\][\s\S]*issue sem seção Acceptance/);
  is(pub('**What to do** a **Files** b **Verification** c'), 0);
  is(mk({ labels: [] }).run('fsd-arq', ['start', '9']), 1, /sem size:S\|M\|L/);
  is(mk({ labels: labels('size:S') }).run('fsd-arq', ['start', '9']), 1, /é size:S: não tem passagem/);
  for (const a of [[], ['start'], ['nada', '9']]) {
    is(mk().run('fsd-arq', a), 2);
  }
  x = mk({}, 'session');
  is(pub(full), 1, /falta --entrega/);
  const e = (o) => x.put('e.json', { ...ex('arquitetura'), card: 9, acceptance: ['item um', 'item dois'], ...o });
  is(pub(full, '--entrega', e({ card: 8 })), 1, /nada foi publicado/);
  is(pub(full, '--entrega', e({})), 0);
  assert.match(x.gh().issues[9].comments[0].body, /\*\*Plan:\*\* mergeGate/);
  x = mk({}, 'session');
  is(pub(`**Plan:** o meu\n${full}`, '--entrega', e({})), 0);
  assert.doesNotMatch(x.gh().issues[9].comments[0].body, /mergeGate/);
});
test('fsd-dev: start in and out of the session, one card at a time, a correction sends the other back, sync', () => {
  const g = gitRepo(),
    x = world({
      agent: 'stuart',
      runner: '',
      issues: { 9: issue(9, { title: 'feat(x): Ação Nova!' }), 8: issue(8) },
      board: { 9: COL.devReady, 8: COL.devReady },
    }),
    d = (...a) =>
      x.run('fsd-dev', a, {
        FSD_REPO: g.repo,
        GIT_AUTHOR_NAME: 't',
        GIT_AUTHOR_EMAIL: 't@t',
        GIT_COMMITTER_NAME: 't',
        GIT_COMMITTER_EMAIL: 't@t',
      });
  is(d('start', '9'), 0, /worktree .*\.claude\/worktrees\/feature-9-acao-nova \| branch feature\/9-acao-nova/);
  assert.equal(g.g(g.repo, 'config', 'branch.feature/9-acao-nova.fsd-issue'), '9');
  is(d('start', '8'), 1, /stuart already has #9 in Developing/);
  is(d('start', '9'), 0);
  is(d('start', '-', 'Só Docs', '--docs'), 0, /branch docs\/so-docs/);
  x.setGh((s) => {
    s.prs = {
      20: PR(20, 'stuart', { headRefName: 'fix/8-t8', body: 'Closes #8', reviews: [RV('bob', 'CHANGES_REQUESTED')] }),
    };
  });
  is(d('start', '8', '--fix'), 0, /#9→Ready for Development/);
  assert.equal(x.col(8), COL.dev);
  is(
    x.run('fsd-dev', ['start', '-', 'seco'], { FSD_REPO: g.repo, FSD_DRY: '1' }),
    0,
    /\[dry\] marcas de feature\/seco: issue=- agent=stuart \(git config\)/,
  );
  for (const a of [['start'], ['start', 'x'], ['start', '-'], ['sync'], []]) {
    is(d(...a), 2);
  }
  is(d('start', '77'), 1, /não encontrado/);
  const w = g.branch('fix/5-a');
  is(d('sync', '-C', w), 0, /^ok\n/);
  writeFileSync(join(w, 'f'), 'meu\n');
  g.g(w, 'commit', '-qam', 'fix: f');
  writeFileSync(join(g.repo, 'f'), 'outro\n');
  g.g(g.repo, 'commit', '-qam', 'fix: g');
  g.g(g.repo, 'push', '-q', 'origin', 'develop');
  is(d('sync', '-C', w), 1, /conflito: f \(resolva/);
  const t = g.branch('fix/6-b');
  g.g(g.repo, 'remote', 'set-url', 'origin', '/nada');
  is(d('sync', '-C', t), 1, /merge falhou/);
});
test('fsd-progress: reads the board, the issues, the PRs, the PAUSE and the boxes; respects everyMin; a failed reading is one line', () => {
  const old = new Date(Date.now() - 45 * 60000).toISOString(),
    x = world({ agent: 'kevin', issues: { 9: issue(9, { updatedAt: old }) }, board: { 9: COL.dev } });
  x.put('inbox/mel', JSON.stringify({ t: old, from: 'a', text: 'b' }) + '\n');
  x.put('PAUSE', '');
  is(
    x.run('fsd-progress', ['--now', '--dry']),
    0,
    /parado: #9 em Developing há 45 min, dono: stuart[\s\S]*aviso parado há 45 min na caixa de mel/,
  );
  assert.deepEqual(x.notices(), []);
  is(x.run('fsd-progress'), 0, /parado: #9/);
  assert.equal(x.notices().length, 2);
  assert.equal(x.run('fsd-progress').stdout, '');
  const f = world({ agent: 'kevin', gh: 'exit 1' }).run('fsd-progress', ['--now']);
  assert.equal(f.status, 0);
  assert.match(f.stderr, /leitura falhou/);
  const fx = world({ agent: 'kevin' });
  assert.match(fx.run('fsd-progress', ['--now', '--fixture', fx.put('f.json', '{')]).stderr, /leitura falhou/);
});
test('fsd-alert: toast, notify-send, file and the issue, in this order; what fails is said; dry shows the comment', () => {
  const mk = (o = {}) => {
    const x = world({ agent: 'kevin', issues: { 147: issue(147) }, ...o }),
      bin = join(x.st, 'bin');
    mkdirSync(bin);
    const on = (c, b) => exe(join(bin, c), b);
    on('powershell.exe', 'exit 1');
    on('notify-send', 'exit 1');
    return {
      x,
      on,
      run: (a, env = {}) => x.run('fsd-alert', a, { PATH: `${bin}:${process.env.PATH}`, ...env }),
      file: () => readFileSync(join(x.st, 'ALERT'), 'utf8'),
    };
  };
  let m = mk();
  is(m.run(['mel', 'travou', 'a\nb']), 0, /^fsd-alert: file,github\n/);
  assert.equal(m.x.gh().issues[147].comments[0].body, '**fsd alert** mel: travou — a b');
  assert.match(m.file(), /\tmel\ttravou\ta b\n/);
  m.on('notify-send', `echo "$*" > ${m.x.st}/ns`);
  is(m.run(['mel', 'x', 'y']), 0, /notify-send,file\n/);
  assert.match(readFileSync(join(m.x.st, 'ns'), 'utf8'), /fsd: mel x: y/);
  m.on('powershell.exe', `echo "$FSD_ALERT_TITLE|$FSD_ALERT_TEXT" > ${m.x.st}/ps`);
  is(m.run(['bob', 'x', 'y']), 0, /toast,file\n/);
  assert.equal(readFileSync(join(m.x.st, 'ps'), 'utf8'), 'fsd: bob|x: y\n');
  m = mk();
  const d = m.run(['mel', 'x', 'y'], { FSD_DRY: '1' });
  assert.match(d.stderr, /\[dry\] gh issue comment 147/);
  m = mk({ gh: 'echo fora >&2; exit 1' });
  const g = m.run(['mel', 'x', 'y']);
  assert.equal(g.stdout, 'fsd-alert: file\n');
  assert.match(g.stderr, /github: fora/);
  is(m.run([]), 0, /^uso/);
  is(m.run(['mel']), 0, /^uso/);
  m = mk({ gh: 'exit 1' });
  assert.match(m.run(['mel', 'x', 'y'], { FSD_STATE: '/dev/null/x' }).stdout, /nenhum canal entregou/);
});
test('fsd-admit, fsd-audit, fsd-diga, fsd-duvida, fsd-espera and fsd-entrega: use, success and refusal', () => {
  const x = world({
    agent: 'kevin',
    issues: {
      1: issue(1, {
        labels: labels('aguardando-autor'),
        comments: [{ author: { login: 'fredericojacobi' }, body: 'Decision (author, 2026): aceito' }],
      }),
      2: issue(2, {
        labels: labels('aguardando-autor'),
        comments: [{ author: { login: 'fredericojacobi' }, body: 'Decision (author, 2026): recuso' }],
      }),
    },
  });
  is(x.run('fsd-admit'), 0, /#1 → #1→Backlog[\s\S]*#2 fechado/);
  assert.equal(x.gh().issues[2].state, 'CLOSED');
  is(world({ agent: 'kevin' }).run('fsd-admit'), 0, /nada a fazer/);
  is(x.run('fsd-admit', [], { FSD_ADMIT_FIXTURE: x.put('a.json', '[]') }), 0, /nada a fazer/);
  const t = x.put('t.jsonl', readFileSync(join(TEAM, 'docs', 'audit-fixtures', 'comando-proibido.jsonl'), 'utf8'));
  is(x.run('fsd-audit', [t, '--role', 'stuart', '--card', '5']), 1, /turno \d+ · comando-proibido/);
  is(x.run('fsd-audit', [t, '--role', 'stuart', '--json']), 1, /"total":/);
  is(x.run('fsd-audit', [x.put('v.jsonl', ''), '--role', 'mel']), 0);
  for (const a of [[], [t], [t, '--role', 'mel', '--card', 'x'], ['/nada', '--role', 'mel']]) {
    is(x.run('fsd-audit', a), 2);
  }
  is(x.run('fsd-diga', ['mel', 'oi', '--urgente', '--ref', '#5']), 0, /para mel \(urgente\)/);
  for (const a of [[], ['mel'], ['mel', 'a', 'b'], ['mel', 'a', '--ref']]) {
    is(x.run('fsd-diga', a), 2);
  }
  for (const a of [
    ['eve', 'oi'],
    ['kevin', 'eu'],
    ['mel', ''],
    ['mel', 'x', '--ref', '5'],
  ]) {
    is(x.run('fsd-diga', a), 1, /não gravada/);
  }
  is(x.run('fsd-diga', ['mel', 'a'], { FSD_AGENT: '' }), 1, /não é um agente/);
  is(x.run('fsd-duvida', ['tecnica', 'como?', '--ref', '#5']), 0, /para mel/);
  is(x.run('fsd-duvida', ['tecnica', 'como?'], { FSD_AGENT: 'mel' }), 0, /para kevin/);
  is(x.run('fsd-duvida', ['fluxo', 'x'], { FSD_AGENT: 'bob' }), 0, /para kevin/);
  is(x.run('fsd-duvida', ['fluxo', 'x']), 1, /precisa de --ref/);
  is(x.run('fsd-duvida', ['autor', 'x', '--ref', '#1']), 0, /comentário no #1/);
  assert.match(x.gh().issues[1].comments.at(-1).body, /Deadlock: author decision needed/);
  is(x.run('fsd-duvida', ['outra', 'x']), 1, /erro: tipo de dúvida/);
  for (const a of [[], ['fluxo'], ['fluxo', 'x', '--ref', 'y'], ['fluxo', 'a', 'b']]) {
    is(x.run('fsd-duvida', a), 2);
  }
  is(x.run('fsd-espera', ['mel', 'x', '--ref', '#5', '--min', '9']), 0, /kevin espera mel em #5/);
  is(x.run('fsd-espera', ['fim']), 0, /encerrada/);
  is(x.run('fsd-espera', ['fim']), 0, /nenhuma espera/);
  is(x.run('fsd-espera', ['kevin', 'x', '--ref', '#5']), 1);
  is(x.run('fsd-espera', ['mel', 'x']), 2);
  is(x.run('fsd-entrega', ['modelo', 'qa']), 0, /"kind"/);
  is(x.run('fsd-entrega', ['modelo', 'x']), 2);
  is(x.run('fsd-entrega', []), 2);
  is(x.run('fsd-entrega', [x.put('e.json', ex('qa')), '--aceite', '2']), 0, /entrega qa #12 válida/);
  is(x.run('fsd-entrega', [x.put('e.json', ex('qa')), '--aceite', 'x']), 2);
  is(
    x.run('fsd-entrega', [x.put('e.json', ex('qa')), '--aceite', '3']),
    1,
    /falta o item 3[\s\S]*rode de novo: fsd-entrega .* --aceite 3/,
  );
  is(x.run('fsd-entrega', [x.put('e.json', '{')]), 1, /não é JSON/);
  is(x.run('fsd-entrega', [x.put('e.json', {})]), 1, /sem kind/);
});
test('the red CI after two approvals wakes the author from the review itself', () => {
  const x = world({
    agent: 'mel',
    runner: '',
    prs: { 20: PR(20, 'stuart', { statusCheckRollup: RED, reviews: [RV('bob')] }) },
  });
  x.run('fsd-review', ['start', '20']);
  is(
    x.run('fsd-review', ['post', '20', 'approve', x.put('t', 'ok')]),
    0,
    /2 aprovações, CI red: o card fica onde está \| avisados: stuart/,
  );
  assert.equal(x.outbox('mel')[0].quiet, undefined);
});
