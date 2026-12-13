import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  statSync,
  existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, relative } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setStatus, readStatus, shown, shownOf, statusFile, STATUSES } from './fsd-status.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const TEAM = join(HERE, '..');
let dir, saved;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'fsd-status-'));
  saved = { s: process.env.FSD_STATE, r: process.env.FSD_STATE_ROOT };
  process.env.FSD_STATE = dir;
  delete process.env.FSD_STATE_ROOT;
  mkdirSync(dirname(statusFile('stuart')), { recursive: true });
});
afterEach(() => {
  process.env.FSD_STATE = saved.s;
  if (saved.r === undefined) {
    delete process.env.FSD_STATE_ROOT;
  } else {
    process.env.FSD_STATE_ROOT = saved.r;
  }
  rmSync(dir, { recursive: true, force: true });
});
const quiet = () => {};

test('eight statuses in three layers', () => {
  assert.deepEqual(STATUSES, [
    'RESTING',
    'CHILLED',
    'BAKING',
    'PROOFING',
    'OVERPROOFED',
    'FLAT',
    'COLLAPSED',
    'FROZEN',
  ]);
});

test('without a file the Baker is RESTING', () => {
  assert.deepEqual(shown('stuart'), { status: 'RESTING', layer: 'base' });
});

test('shown: lock, else BAKING while a turn runs, else declared, else base', () => {
  setStatus('stuart', 'base', 'CHILLED', { by: 't' });
  assert.equal(shown('stuart').status, 'CHILLED');
  setStatus('stuart', 'declared', 'PROOFING', { by: 't', reason: 'step-review' });
  assert.deepEqual(shown('stuart'), { status: 'PROOFING', reason: 'step-review', layer: 'declared' });
  assert.equal(shown('stuart', { turnRunning: true }).status, 'BAKING');
  setStatus('stuart', 'lock', 'OVERPROOFED', { by: 't' });
  assert.deepEqual(shown('stuart', { turnRunning: true }), { status: 'OVERPROOFED', layer: 'lock' });
});

test('none leaves the lock or clears declared, and the other layers stay', () => {
  setStatus('stuart', 'declared', 'PROOFING', { by: 't', reason: 'query' });
  setStatus('stuart', 'lock', 'OVERPROOFED', { by: 't' });
  setStatus('stuart', 'declared', 'none', { by: 't' });
  let st = readStatus('stuart', quiet);
  assert.equal(st.declared, null);
  assert.equal(st.lock?.value, 'OVERPROOFED');
  setStatus('stuart', 'lock', 'none', { by: 't' });
  st = readStatus('stuart', quiet);
  assert.equal(st.lock, null);
  assert.equal(st.base.value, 'RESTING');
});

test('a value outside its layer is refused and nothing is written', () => {
  const cases = [
    ['base', 'none', {}],
    ['base', 'FROZEN', {}],
    ['lock', 'BAKING', {}],
    ['declared', 'PROOFING', {}],
    ['declared', 'PROOFING', { reason: 'lunch' }],
    ['declared', 'FLAT', {}],
    ['mood', 'RESTING', {}],
  ];
  for (const [layer, value, o] of cases) {
    assert.throws(
      () => setStatus('stuart', /** @type {any} */ (layer), value, { by: 't', ...o }),
      /aceita|desconhecida/,
    );
  }
  assert.throws(() => setStatus('stuart', 'base', 'CHILLED', /** @type {any} */ ({})), /sem by/);
  assert.equal(existsSync(statusFile('stuart')), false);
});

test('each layer records who wrote it and when', () => {
  process.env.FSD_NOW = '2026-12-13T10:00:00Z';
  try {
    setStatus('stuart', 'lock', 'FROZEN', { by: 'fsd-stop' });
  } finally {
    delete process.env.FSD_NOW;
  }
  assert.deepEqual(readStatus('stuart', quiet).lock, {
    value: 'FROZEN',
    at: '2026-12-13T10:00:00.000Z',
    by: 'fsd-stop',
  });
  assert.equal(statSync(statusFile('stuart')).mode & 0o777, 0o600);
});

test('garbage in the file reads as base RESTING with a warning, and the next write repairs it', () => {
  for (const junk of ['{ "base": ', 'null', '[1,2]', '"x"']) {
    writeFileSync(statusFile('stuart'), junk);
    const w = [];
    assert.deepEqual(
      readStatus('stuart', (m) => w.push(m)),
      {
        base: { value: 'RESTING', at: new Date(0).toISOString(), by: 'fsd-status' },
        declared: null,
        lock: null,
      },
    );
    assert.match(w.join('\n'), /vale RESTING/);
  }
  writeFileSync(statusFile('stuart'), JSON.stringify({ base: { value: 'NAPPING', at: 'x', by: 'y' }, lock: 7 }));
  const w = [];
  const st = readStatus('stuart', (m) => w.push(m));
  assert.equal(st.base.value, 'RESTING');
  assert.equal(st.lock, null);
  assert.match(w[0], /camada inválida em status\.json \(base, lock\)/);
  setStatus('stuart', 'base', 'CHILLED', { by: 't' });
  assert.equal(JSON.parse(readFileSync(statusFile('stuart'), 'utf8')).lock, null);
});

test('two writers at once on different layers: both writes survive', async () => {
  const mod = join(HERE, 'fsd-status.mjs');
  const write = (layer, value, n) =>
    new Promise((res, rej) => {
      const code = `import { setStatus } from ${JSON.stringify(mod)};
for (let i = 0; i < ${n}; i++) setStatus('stuart', ${JSON.stringify(layer)}, i === ${n - 1} ? ${JSON.stringify(value)} : (${JSON.stringify(layer)} === 'base' ? 'RESTING' : 'none'), { by: ${JSON.stringify(layer)} });`;
      const p = spawn(process.execPath, ['--input-type=module', '-e', code], {
        env: { ...process.env, FSD_STATE: dir },
      });
      let err = '';
      p.stderr.on('data', (d) => (err += d));
      p.on('exit', (c) => (c === 0 ? res(0) : rej(new Error(err))));
    });
  await Promise.all([write('base', 'CHILLED', 40), write('lock', 'FLAT', 40)]);
  const st = readStatus('stuart', quiet);
  assert.equal(st.base.value, 'CHILLED');
  assert.equal(st.lock?.value, 'FLAT');
  assert.deepEqual(
    readdirSync(dirname(statusFile('stuart'))).filter((f) => f !== 'stuart.json'),
    [],
    'no temporary file or lock is left behind',
  );
});

test('each role has its own status file, also without FSD_STATE_ROOT', () => {
  assert.notEqual(statusFile('stuart'), statusFile('mel'));
  setStatus('mel', 'lock', 'FROZEN', { by: 'test' });
  assert.notEqual(readStatus('stuart', quiet).lock?.value, 'FROZEN');
  assert.equal(readStatus('mel', quiet).lock?.value, 'FROZEN');
});

test('shownOf is pure: the same layers and turn give the same answer', () => {
  const st = readStatus('stuart', quiet);
  assert.deepEqual(shownOf(st, false), shownOf(st, false));
});

// A4: os arquivos de status só são gravados por setStatus. Um script novo que gravasse status.json (ou chamasse statusFile)
// por fora quebraria a garantia de um escritor só: o teste lista os fontes do time que citam o arquivo.
test('only setStatus writes', () => {
  const skip = new Set(['node_modules', '.git']);
  const files = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (skip.has(e.name)) {
        continue;
      }
      const p = join(d, e.name);
      if (e.isDirectory()) {
        walk(p);
      } else if (e.isFile() && !e.name.endsWith('.test.mjs') && !/\.(json|md|tsv|txt)$/.test(e.name)) {
        files.push(p);
      }
    }
  };
  walk(TEAM);
  const writers = files
    .filter((f) => /(?<![\w.-])status\.json\b|\bstatusFile\s*\(/.test(readFileSync(f, 'utf8')))
    .map((f) => relative(TEAM, f));
  assert.deepEqual(writers, ['bin/fsd-status.mjs']);
});
