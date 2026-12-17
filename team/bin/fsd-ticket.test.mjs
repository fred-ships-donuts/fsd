// #354: o Ticket ganha id, by e at do comando, vai para o journal e vira Markdown.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  statSync,
  existsSync,
  appendFileSync,
  mkdirSync,
  copyFileSync,
  chmodSync,
} from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { tmpdir, userInfo } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  model,
  record,
  render,
  nextId,
  readJournal,
  journalPath,
  withLock,
  prefixClashes,
  cell,
} from './fsd-ticket.mjs';
import { DIR } from './fsd-contract.mjs';

const BIN = dirname(fileURLToPath(import.meta.url));
const tray = {
  type: 'object',
  'x-prefix': 'TR',
  'x-label': 'Tray',
  'x-ref': 'required',
  'x-script': ['kind', 'v', 'id', 'by', 'at', 'ref'],
  additionalProperties: false,
  required: ['kind', 'v', 'id', 'by', 'at', 'ref', 'title', 'steps'],
  properties: {
    kind: { const: 'tray' },
    v: { type: 'integer' },
    id: { type: 'string', pattern: '^TR-[0-9]+-[0-9]+$' },
    by: { type: 'string' },
    at: { type: 'string' },
    ref: { type: 'string' },
    title: { type: 'string', minLength: 3 },
    steps: { type: 'array', minItems: 1, maxItems: 7, items: { type: 'string' } },
    size: { enum: ['S', 'M', 'L'] },
  },
};
const world = (schemas = { tray }) => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-schemas-'));
  for (const [k, s] of Object.entries(schemas)) {
    writeFileSync(join(dir, `${k}.schema.json`), JSON.stringify(s));
  }
  return { dir, state: mkdtempSync(join(tmpdir(), 'tk-state-')) };
};
const entry = { title: 'Tray one', steps: ['write the test', 'make it pass'] };
const lines = (state) => readFileSync(journalPath(state), 'utf8').trim().split('\n').length;

test('record fills id, by and at, and appends one line to the journal', () => {
  const w = world();
  const at = new Date('2026-12-13T10:00:00.000Z');
  const r = record('tray', entry, { ...w, ref: '#5', now: () => at });
  assert.equal(r.ok, true, r.errors?.join());
  assert.deepEqual(r.ticket, {
    kind: 'tray',
    v: 1,
    id: 'TR-5-1',
    by: userInfo().username,
    at: '2026-12-13T10:00:00.000Z',
    ref: '#5',
    ...entry,
  });
  assert.equal(lines(w.state), 1);
  assert.equal(record('tray', entry, { ...w, ref: '#5' }).ticket.id, 'TR-5-2');
  assert.equal(record('tray', entry, { ...w, ref: '#6' }).ticket.id, 'TR-6-1'); // seq por prefixo e issue
  assert.equal(lines(w.state), 3);
  assert.deepEqual(readJournal(w.state).at(-1).id, 'TR-6-1');
  assert.match(record('tray', entry, { ...w, ref: '#5' }).ticket.at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
});

test('record refuses script fields, a bad entry, a missing ref and a kind without x-prefix; nothing is written', () => {
  const w = world({ tray, plain: { type: 'object' } });
  for (const k of ['id', 'by', 'v', 'kind', 'at']) {
    const r = record('tray', { ...entry, [k]: 'x' }, { ...w, ref: '#5' });
    assert.deepEqual(r.errors, [`$.${k}: preenchido pelo script, não envie`], k);
  }
  // mesmo quando o schema esquece de listar o campo no x-script
  const loose = world({ tray: { ...tray, 'x-script': [], required: ['title'] } });
  assert.deepEqual(record('tray', { ...entry, by: 'kevin' }, { ...loose, ref: '#5' }).errors, [
    '$.by: preenchido pelo script, não envie',
  ]);
  assert.deepEqual(record('tray', { title: 'ab', steps: [] }, { ...w, ref: '#5' }).errors, [
    '$.title: vazio ou curto demais (mínimo 3)',
    '$.steps: pelo menos 1 item(ns)',
  ]);
  assert.match(record('tray', entry, w).errors[0], /exige o issue/);
  assert.match(record('tray', entry, { ...w, ref: '5' }).errors[0], /use #N/);
  assert.match(record('plain', {}, w).errors[0], /não tem x-prefix/);
  assert.match(record('nada', {}, w).errors[0], /tipo desconhecido/);
  assert.match(record('../tray', {}, w).errors[0], /tipo desconhecido/);
  assert.equal(existsSync(journalPath(w.state)), false);
});

test('no issue: the id uses 0; the journal is created 0600 in a 0700 folder', () => {
  const w = world({ tray: { ...tray, 'x-ref': undefined, required: tray.required.filter((k) => k !== 'ref') } });
  const r = record('tray', entry, w);
  assert.equal(r.ticket.id, 'TR-0-1');
  assert.equal(r.ticket.ref, undefined);
  assert.equal(statSync(journalPath(w.state)).mode & 0o777, 0o600);
  assert.equal(statSync(join(w.state, 'tickets')).mode & 0o777, 0o700);
});

test('ids never repeat', async () => {
  const w = world();
  const code = `import { record } from ${JSON.stringify(join(BIN, 'fsd-ticket.mjs'))};
    const [dir, state] = process.argv.slice(1);
    for (let i = 0; i < 5; i++) {
      const r = record('tray', { title: 'par', steps: ['a'] }, { dir, state, ref: '#5', now: () => new Date(0) });
      if (!r.ok) { console.error(r.errors.join()); process.exit(1); }
    }`;
  const runs = Array.from(
    { length: 8 },
    () =>
      new Promise((res) => {
        const c = spawn(process.execPath, ['--input-type=module', '-e', code, w.dir, w.state], { stdio: 'inherit' });
        c.on('exit', res);
      }),
  );
  assert.deepEqual(await Promise.all(runs), Array(8).fill(0));
  const ids = readJournal(w.state).map((t) => t.id);
  assert.equal(ids.length, 40);
  assert.equal(new Set(ids).size, 40); // mesmo milissegundo (now fixo), ids diferentes
  assert.deepEqual(
    ids.map((i) => Number(i.split('-')[2])).sort((a, b) => a - b),
    Array.from({ length: 40 }, (_, i) => i + 1),
  );
});

test('the lock: a dead owner is taken over; a live one makes record give up without writing', () => {
  const w = world();
  const t = join(w.state, 'tickets');
  mkdirSync(t, { recursive: true });
  writeFileSync(join(t, '.lock'), JSON.stringify({ pid: 2 ** 22 + 7, start: '1', boot: 'x' })); // morto
  assert.equal(record('tray', entry, { ...w, ref: '#5' }).ticket.id, 'TR-5-1');
  assert.equal(existsSync(join(t, '.lock')), false); // solta a trava
  const live = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 10000)']);
  try {
    writeFileSync(join(t, '.lock'), String(live.pid));
    assert.throws(() => record('tray', entry, { ...w, ref: '#5', waitMs: 50 }), { code: 'ELOCKED' });
    assert.equal(lines(w.state), 1);
  } finally {
    live.kill();
  }
  assert.throws(() => withLock(t, () => {}, 0), { code: 'ELOCKED' });
});

test('a cut last line is skipped and the next Ticket starts on its own line', () => {
  const w = world();
  record('tray', entry, { ...w, ref: '#5' });
  appendFileSync(journalPath(w.state), '{"kind":"tray","id":"TR-5-');
  const r = record('tray', entry, { ...w, ref: '#5' });
  assert.equal(r.ticket.id, 'TR-5-2');
  assert.deepEqual(
    readJournal(w.state).map((x) => x.id),
    ['TR-5-1', 'TR-5-2'],
  );
});

test('nextId: highest seq of the same prefix and issue + 1', () => {
  const ts = [{ id: 'TR-5-1' }, { id: 'TR-5-9' }, { id: 'TR-50-20' }, { id: 'XR-5-30' }, { id: 'TR-5-x' }, {}];
  assert.equal(nextId(ts, 'TR', 5), 'TR-5-10');
  assert.equal(nextId(ts, 'TR', 7), 'TR-7-1');
  assert.equal(nextId([], 'TR', 0), 'TR-0-1');
});

test('render: fixed header and one table; untrusted text cannot ping, break the table or inject HTML', () => {
  const w = world();
  record(
    'tray',
    { title: 'Ask @fsd-kevin | now\n<b>x</b> & more', steps: ['one', 'two'], size: 'M' },
    { ...w, ref: '#5', user: 'fsd-mel', now: () => new Date('2026-12-13T10:00:00Z') },
  );
  const r = render('TR-5-1', w);
  assert.equal(r.ok, true);
  assert.ok(r.markdown.startsWith('Tray (fsd-mel, 2026-12-13) TR-5-1\n'), r.markdown);
  assert.equal(r.markdown.match(/^\|---\|---\|$/gm).length, 1);
  assert.match(r.markdown, /\| ref \| #5 \|/);
  assert.match(r.markdown, /\| steps \| one<br>two \|/);
  assert.match(r.markdown, /\| title \| Ask @&#8203;fsd-kevin \\\| now<br>&lt;b&gt;x&lt;\/b&gt; &amp; more \|/);
  assert.doesNotMatch(r.markdown, /@fsd-kevin/);
  for (const row of r.markdown.split('\n').filter((l) => l.startsWith('| '))) {
    assert.equal(row.replace(/\\\|/g, '').split('|').length, 4, row); // duas colunas
  }
  assert.match(render('TR-5-9', w).errors[0], /TR-5-9: Ticket desconhecido/);
  assert.equal(cell({ toString: () => '@x' }), '@&#8203;x');
});

test('render: without x-label the kind is capitalized; objects are compact JSON', () => {
  const w = world({ msg: { type: 'object', 'x-prefix': 'MS', properties: { body: { type: 'object' } } } });
  record('msg', { body: { a: [1, 2] } }, { ...w, user: 'fsd-bob' });
  const md = render('MS-0-1', w).markdown;
  assert.match(md, /^Msg \(fsd-bob, \d{4}-\d\d-\d\d\) MS-0-1\n/);
  assert.match(md, /\| body \| \{"a":\[1,2\]\} \|/);
});

test('model: Baker fields empty by type, script fields absent, rules apart', () => {
  const w = world();
  const r = model('tray', w);
  assert.deepEqual(r.entry, { title: '', steps: [], size: '' });
  assert.ok(r.rules.includes('# title: string, obrigatório, mínimo 3'), r.rules.join('\n'));
  assert.ok(r.rules.includes('# steps: array, obrigatório, pelo menos 1 item(ns), no máximo 7 item(ns)'));
  assert.ok(r.rules.includes('# size: any, opcional, um de S, M, L'));
  assert.ok(r.rules.every((l) => l.startsWith('# ')));
  assert.match(model('nada', w).errors[0], /tipo desconhecido/);
});

test('one prefix belongs to one kind (the journal is per role)', () => {
  assert.deepEqual(prefixClashes(DIR), []);
  const w = world({ tray, other: { ...tray }, msg: { 'x-prefix': 'MS' } });
  assert.deepEqual(prefixClashes(w.dir), ['TR: other, tray']);
});

const cli = (args, input) => spawnSync(join(BIN, 'fsd-ticket'), args, { encoding: 'utf8', input });
test('fsd-ticket CLI: usage is exit 2, unknown kind or id is exit 1 with the reason on stderr', () => {
  assert.equal(cli([]).status, 2);
  assert.equal(cli(['model']).status, 2);
  assert.equal(cli(['record', 'tray']).status, 2);
  assert.equal(cli(['model', 'tray', '--ref', '5']).status, 2);
  assert.equal(cli(['model', 'tray', '--x']).status, 2);
  const m = cli(['model', 'nada']);
  assert.equal(m.status, 1);
  assert.match(m.stderr, /tipo desconhecido/);
  const st = mkdtempSync(join(tmpdir(), 'tk-cli-'));
  const r = spawnSync(join(BIN, 'fsd-ticket'), ['render', 'TR-5-1'], {
    encoding: 'utf8',
    env: { ...process.env, FSD_STATE: st },
  });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /TR-5-1: Ticket desconhecido/);
  const bad = cli(['record', 'tray', '-'], '{');
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /não é JSON válido/);
});

test('fsd-ticket CLI end to end: record tray on issue 5 gives TR-5-1, render gives the header and one table', () => {
  // O mundo de teste: o CLI e seus módulos copiados com um schema tray em contracts/ (o DIR é relativo ao módulo).
  const root = mkdtempSync(join(tmpdir(), 'tk-e2e-'));
  mkdirSync(join(root, 'bin'));
  mkdirSync(join(root, 'contracts'));
  for (const f of ['fsd-ticket', 'fsd-ticket.mjs', 'fsd-contract.mjs', 'fsd-pid.mjs']) {
    copyFileSync(join(BIN, f), join(root, 'bin', f));
  }
  chmodSync(join(root, 'bin', 'fsd-ticket'), 0o755);
  writeFileSync(join(root, 'contracts', 'tray.schema.json'), JSON.stringify(tray));
  const state = mkdtempSync(join(tmpdir(), 'tk-e2e-state-'));
  writeFileSync(join(root, 'entry.json'), JSON.stringify(entry));
  const run = (args) =>
    spawnSync(join(root, 'bin', 'fsd-ticket'), args, { encoding: 'utf8', env: { ...process.env, FSD_STATE: state } });

  const rec = run(['record', 'tray', join(root, 'entry.json'), '--ref', '#5']);
  assert.equal(rec.status, 0, rec.stderr);
  const t = JSON.parse(rec.stdout);
  assert.equal(t.id, 'TR-5-1');
  assert.equal(t.by, userInfo().username);
  assert.match(t.at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  assert.equal(lines(state), 1);

  // Um Ticket da Mel no mesmo journal (o journal é por papel; aqui só o cabeçalho importa).
  appendFileSync(journalPath(state), `${JSON.stringify({ ...t, id: 'TR-7-1', ref: '#7', by: 'fsd-mel' })}\n`);
  const md = run(['render', 'TR-7-1']);
  assert.equal(md.status, 0, md.stderr);
  assert.ok(md.stdout.startsWith('Tray (fsd-mel, '), md.stdout);
  assert.equal(md.stdout.match(/^\|---\|---\|$/gm).length, 1);
  const own = run(['render', 'TR-5-1']);
  assert.equal(own.status, 0, own.stderr);
  assert.ok(own.stdout.startsWith(`Tray (${userInfo().username}, `), own.stdout);
});

test('fsd-deliver modelo still works and says the new name on stderr', () => {
  const r = spawnSync(join(BIN, 'fsd-deliver'), ['template', 'triage'], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, readFileSync(join(DIR, 'examples', 'triage', 'valid.json'), 'utf8')); // stdout igual
  assert.match(r.stderr, /fsd-deliver modelo is now fsd-ticket model/);
});
