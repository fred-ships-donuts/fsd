import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { COLUMNS, TRANSITIONS } from './fsd-stages.mjs';
import { render, main, SKILLS, DOC, START, END } from './fsd-flow.mjs';

const BIN = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(BIN, '../..');
const cap = (a) => a[0].toUpperCase() + a.slice(1);
const quiet = (fn) => {
  const log = console.log;
  const out = [];
  console.log = (...a) => out.push(a.join(' '));
  try {
    return [fn(), out.join('\n')];
  } finally {
    console.log = log;
  }
};

test('every column appears with its owners', () => {
  const out = render();
  for (const c of Object.values(COLUMNS)) {
    assert.ok(out.includes(c.who.length ? `${c.base}<br/>${c.who.map(cap).join(', ')}` : c.base), c.base);
  }
});

test('transitions only use column keys', () => {
  for (const t of TRANSITIONS) {
    assert.ok(t.from === 'any' || COLUMNS[t.from], `from ${t.from}`);
    assert.ok(COLUMNS[t.to], `to ${t.to}`);
  }
});

// Commands that write a column: team/bin/<by> has STAGE.<to> in board(...), or gets there through afterReview (fsd-lib.mjs).
const src = (f) => readFileSync(join(BIN, f), 'utf8');
// Callers of boardPr/afterReview use cardColumn (#187): they write every column it returns.
const COLUMN_FN = ['review', 'changes', 'dev', 'mergeReady', 'done'];
const writes = (text) => [
  ...[...text.matchAll(/board\([^\n]*?STAGE\.(\w+)/g)].map((m) => m[1]),
  ...(/boardPr\(/.test(text) ? COLUMN_FN : []),
];

test('each command edge writes its target', () => {
  for (const t of TRANSITIONS.filter((x) => x.by !== 'manual')) {
    assert.ok(existsSync(join(BIN, t.by)), `team/bin/${t.by} does not exist`);
    const direct = writes(src(t.by)).includes(t.to);
    const viaReview = /afterReview/.test(src(t.by)) && writes(src('fsd-lib.mjs')).includes(t.to);
    assert.ok(direct || viaReview, `${t.by} does not write ${t.to}`);
  }
});

test('every column a command writes has an inbound edge', () => {
  const files = readdirSync(BIN).filter(
    (f) => !f.includes('.test.') && !f.endsWith('.json') && f !== 'fsd-board' && f !== 'fsd-stages.mjs',
  );
  for (const f of files) {
    for (const k of writes(src(f))) {
      assert.ok(
        TRANSITIONS.some((t) => t.to === k),
        `${f} writes ${k} with no edge in TRANSITIONS`,
      );
    }
  }
});

test('skills named in the diagram exist', () => {
  const dirs = readdirSync(join(BIN, '../agents')).map((a) => join(BIN, '../agents', a, 'claude/skills'));
  for (const s of Object.values(SKILLS).flat()) {
    assert.ok(
      dirs.some((d) => existsSync(join(d, s))),
      `skill ${s}`,
    );
  }
});

test('every column with an owner action has a skill and the blocked detour', () => {
  const out = render();
  for (const k of Object.keys(COLUMNS).filter((x) => x !== 'done')) {
    assert.ok(out.includes(`  ${k} -.-> blocked`), `blocked from ${k}`);
  }
  for (const k of ['backlog', 'mergeReady']) {
    assert.ok(out.includes(`  sk_${k} -.- ${k}`), `skill on ${k}`);
  }
});

test('block has the detours and balanced node ids', () => {
  const out = render();
  for (const w of ['Changes Requested', 'blocked', 'action denied', 'writing-handoffs', 'running-qa-workflow']) {
    assert.ok(out.includes(w), w);
  }
  assert.equal(out.split('```').length, 3);
  const defined = new Set([...out.matchAll(/^\s+(\w+)(?:\[|\(\[|\{\{)/gm)].map((m) => m[1]));
  for (const m of out.matchAll(/^\s+(\w+) (?:-->|-\.->|-\.-)(?:\|[^|]*\|)? (\w+)/gm)) {
    for (const id of [m[1], m[2]]) {
      assert.ok(defined.has(id), `node ${id} without a definition`);
    }
  }
});

test('staleness: a changed owner makes --check fail until --write', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-'));
  const f = join(dir, 'CONTRIBUTING.md');
  writeFileSync(f, `x\n${START}\nold\n${END}\ny\n`);
  const [r1, o1] = quiet(() => main(['--check'], f));
  assert.equal(r1, 1);
  assert.match(o1, /CONTRIBUTING\.md is out of date/);
  assert.equal(quiet(() => main(['--write'], f))[0], 0);
  assert.equal(quiet(() => main(['--check'], f))[0], 0);
  const other = { ...COLUMNS, dev: { ...COLUMNS.dev, who: ['bob'] } };
  assert.notEqual(render(other), render());
});

test('missing markers → exit 2, file untouched', () => {
  const f = join(mkdtempSync(join(tmpdir(), 'flow-')), 'CONTRIBUTING.md');
  writeFileSync(f, 'no markers\n');
  const [r, o] = quiet(() => main(['--write'], f));
  assert.equal(r, 2);
  assert.match(o, /missing the markers/);
  assert.equal(readFileSync(f, 'utf8'), 'no markers\n');
});

test('the real CONTRIBUTING.md is up to date; links without copies', () => {
  assert.equal(quiet(() => main(['--check'], DOC))[0], 0);
  for (const f of ['team/README.md', 'team/common/team.md']) {
    const t = readFileSync(join(ROOT, f), 'utf8');
    assert.ok(t.includes('CONTRIBUTING.md#2-project-board'), f);
    assert.ok(!t.includes('flowchart') && !t.includes('flow:start'), f);
  }
});
