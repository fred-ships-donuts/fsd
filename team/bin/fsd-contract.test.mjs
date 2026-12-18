// F3.7: every schema has a valid example and invalid ones (T3.7.1); Definition of Done per kind (T3.7.4); acceptance
// traceability (T3.7.5); fsd-deliver saves only the valid one and returns the error (T3.7.2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, mkdtempSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KINDS, DIR, loadSchema, checkDelivery, validate, dodErrors } from './fsd-contract.mjs';
import { JUDGE_SCHEMA } from './fsd-judge.mjs';
import { TASK_OF } from './fsd-dispatch.mjs';

const BIN = dirname(fileURLToPath(import.meta.url));
const ex = (k) =>
  readdirSync(join(DIR, 'examples', k)).map((f) => ({
    f,
    j: JSON.parse(readFileSync(join(DIR, 'examples', k, f), 'utf8')),
  }));

test('the seven contracts exist', () =>
  assert.deepEqual(KINDS(), ['architecture', 'code-delivery', 'message', 'qa', 'review', 'triage', 'verdict']));

for (const k of ['architecture', 'code-delivery', 'message', 'qa', 'review', 'triage', 'verdict']) {
  test(`${k}: the valid example passes, each invalid one fails with its reason`, () => {
    const all = ex(k);
    const valid = all.filter((x) => x.f === 'valid.json'),
      bad = all.filter((x) => x.f.startsWith('invalid-'));
    assert.equal(valid.length, 1);
    assert.ok(bad.length >= 2, `${k}: at least 2 invalid ones`);
    assert.deepEqual(checkDelivery(valid[0].j).errors, []);
    for (const b of bad) {
      const e = checkDelivery(b.j.data).errors;
      assert.ok(
        e.some((x) => x.includes(b.j._why)),
        `${k}/${b.f}: ${e.join(' | ')}`,
      );
    }
  });
}

test('Definition of Done: every task kind has its own fixed list, and a missing item makes it invalid', () => {
  for (const k of ['triage', 'architecture', 'review', 'code-delivery', 'qa']) {
    const s = loadSchema(k);
    assert.ok(s['x-dod'].length >= 3, k);
    const v = ex(k).find((x) => x.f === 'valid.json').j;
    for (const item of s['x-dod']) {
      const c = structuredClone(v);
      delete c.dod[item];
      assert.ok(
        checkDelivery(c).errors.some((e) => e.includes(`dod.${item}`)),
        `${k} without ${item}`,
      );
    }
  }
  const lists = ['triage', 'architecture', 'review', 'code-delivery', 'qa'].map((k) => loadSchema(k)['x-dod'].join());
  assert.equal(new Set(lists).size, lists.length); // each kind has its own list
});

test('Stuart says what changed in the wizard when the delivery or the branch touches src/cli/wizard/ or src/cli/ui/', () => {
  const v = ex('code-delivery').find((x) => x.f === 'valid.json').j;
  assert.deepEqual(checkDelivery(v).errors, []);
  for (const f of ['src/cli/ui/screens/Done.tsx', './src/cli/wizard/steps.ts']) {
    assert.match(
      checkDelivery({ ...v, files: [f] }).errors.join(),
      /\$\.wizard: required because the delivery changes src\/cli/,
    );
    assert.match(checkDelivery(v, { changed: [f] }).errors.join(), /\$\.wizard: required/); // the branch diff counts
    assert.deepEqual(checkDelivery({ ...v, files: [f], wizard: 'Esc on step 2 goes back to step 1.' }).errors, []);
  }
  assert.deepEqual(checkDelivery(v, { changed: ['src/cli/core/fs.ts', 'src/cli/wizardy.ts'] }).errors, []);
  assert.match(checkDelivery({ ...v, wizard: 'short' }).errors.join(), /wizard/); // minLength
});

test('traceability: Stuart and Bob cite every numbered item of the card acceptance', () => {
  for (const k of ['code-delivery', 'qa']) {
    const v = ex(k).find((x) => x.f === 'valid.json').j; // cites items 1 and 2
    assert.deepEqual(checkDelivery(v, { acceptance: 2 }).errors, []);
    assert.match(checkDelivery(v, { acceptance: 3 }).errors.join(), /missing acceptance item 3/);
    assert.match(checkDelivery(v, { acceptance: 1 }).errors.join(), /item 2 is not in the acceptance/);
  }
});

test('the verdict contract is the judge schema; every task kind of decide() has a contract', () => {
  const s = loadSchema('verdict');
  for (const [k, v] of Object.entries(JUDGE_SCHEMA.properties)) {
    assert.deepEqual(s.properties[k], v, k);
  }
  const kinds = Object.values(TASK_OF)
    .flat()
    .map((t) => (t.kind === 'fix' ? 'code-delivery' : t.kind));
  for (const k of kinds) {
    assert.ok(KINDS().includes(k), k);
  }
});

test('validate: unknown kind, wrong type and extra fields are reported', () => {
  assert.match(checkDelivery({ kind: 'nothing' }).errors[0], /unknown kind/);
  assert.deepEqual(validate({ type: 'integer' }, 1.5), ['$: expected integer, got number']);
  assert.match(validate({ type: 'object', additionalProperties: false, properties: {} }, { x: 1 })[0], /unknown field/);
});

const run = (args, state) =>
  spawnSync(join(BIN, 'fsd-deliver'), args, { env: { ...process.env, FSD_STATE: state }, encoding: 'utf8' });
test('fsd-deliver: valid → saved (0600); invalid → nothing saved, errors and the fix command; bad usage → 2', () => {
  const st = mkdtempSync(join(tmpdir(), 'ent-')),
    d = mkdtempSync(join(tmpdir(), 'entf-'));
  const good = join(d, 'good.json');
  writeFileSync(good, readFileSync(join(DIR, 'examples', 'code-delivery', 'valid.json')));
  const r = run([good, '--acceptance', '2'], st);
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /valid .*delivery.* →/);
  const saved = r.stdout.split('→ ')[1].trim();
  assert.ok(existsSync(saved));
  assert.ok(saved.startsWith(join(st, 'entregas', 'code-delivery')));
  const bad = join(d, 'bad.json');
  writeFileSync(
    bad,
    JSON.stringify(JSON.parse(readFileSync(join(DIR, 'examples', 'qa', 'invalid-no-evidence.json'), 'utf8')).data),
  );
  const b = run([bad], st);
  assert.equal(b.status, 1);
  assert.match(b.stdout, /invalid delivery.*card does not move/);
  assert.match(b.stdout, /evidence: required/);
  assert.match(b.stdout, /Fix the file and run again: fsd-deliver/);
  assert.equal(existsSync(join(st, 'entregas', 'qa')), false);
  assert.equal(run([good, '--acceptance', 'x'], st).status, 2);
  assert.equal(run([], st).status, 2);
  writeFileSync(join(d, 'nojson'), '{');
  assert.equal(run([join(d, 'nojson')], st).status, 1);
});

// #353: two phases (entry/recorded) and the conditional rules of the new schemas.
const tray = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'title', 'steps'],
  'x-script': ['id', 'steps[].k'],
  properties: {
    id: { type: 'string' },
    title: { type: 'string' },
    steps: {
      type: 'array',
      maxItems: 7,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['k', 'do'],
        properties: { k: { type: 'integer', maximum: 7 }, do: { type: 'string' } },
      },
    },
  },
};

test('entry refuses x-script fields and ignores their required', () => {
  const entry = { title: 't', steps: [{ do: 'a' }, { do: 'b' }] };
  assert.deepEqual(validate(tray, entry, { phase: 'entry' }), []);
  assert.deepEqual(validate(tray, entry), ['$.id: required', '$.steps[0].k: required', '$.steps[1].k: required']);
  const smuggled = { id: 'x', title: 't', steps: [{ do: 'a' }, { k: 2, do: 'b' }] };
  assert.deepEqual(validate(tray, smuggled, { phase: 'entry' }), [
    '$.id: filled in by the script, do not send it',
    '$.steps[1].k: filled in by the script, do not send it',
  ]);
  const recorded = { id: 'x', title: 't', steps: [{ k: 1, do: 'a' }] };
  assert.deepEqual(validate(tray, recorded, { phase: 'recorded' }), []);
  assert.deepEqual(validate(tray, { title: 't', steps: [] }, { phase: 'entry' }), []); // empty list: nothing to refuse
  const nested = {
    type: 'object',
    'x-script': ['a[].b[].c'],
    properties: { a: { type: 'array', items: { type: 'object', properties: { b: { type: 'array' } } } } },
  };
  assert.deepEqual(validate(nested, { a: [{ b: [] }, { b: [{}, { c: 1 }] }] }, { phase: 'entry' }), [
    '$.a[1].b[1].c: filled in by the script, do not send it',
  ]);
  assert.deepEqual(validate({ type: 'object', 'x-script': ['id', 3] }, { id: 'x' }, { phase: 'entry' }), [
    '$: invalid schema: x-script only accepts paths (string)',
  ]); // an entry that is not a path: schema error, not an exception
  assert.deepEqual(validate({ type: 'integer' }, 'x', '$.n'), ['$.n: expected integer, got string']); // path as a string
});

test('maxItems and maximum', () => {
  const steps = (n) => Array.from({ length: n }, (_, i) => ({ k: i + 1, do: 's' }));
  assert.deepEqual(validate(tray, { id: 'x', title: 't', steps: steps(7) }), []);
  assert.deepEqual(validate(tray, { id: 'x', title: 't', steps: steps(8) }), [
    '$.steps: at most 7 item(s)',
    '$.steps[7].k: maximum 7',
  ]);
});

const obj = (extra) => ({ type: 'object', properties: {}, ...extra });
test('conditions: scalar is equal, list is belongs, f.length is the size, all keys hold, absent does not hold', () => {
  const r = obj({ 'x-required-if': [{ if: { type: ['up', 'down'], 'steps.length': 0 }, fields: ['why'] }] });
  assert.deepEqual(validate(r, { type: 'up', steps: [] }), [
    '$.why: required when type="up"|"down" and steps.length=0',
  ]);
  assert.deepEqual(validate(r, { type: 'down', steps: [] }).length, 1);
  assert.deepEqual(validate(r, { type: 'side', steps: [] }), []); // does not belong
  assert.deepEqual(validate(r, { type: 'up', steps: [1] }), []); // different size
  assert.deepEqual(validate(r, { type: 'up' }), []); // absent field: does not hold
  assert.deepEqual(validate(obj({ 'x-required-if': [{ if: { a: 1 }, fields: ['b'] }] }), { a: '1' }), []); // scalar: ===
});

test('x-required-if', () => {
  const s = obj({ 'x-required-if': [{ if: { verdict: 'changes' }, fields: ['reason'] }] });
  assert.deepEqual(validate(s, { verdict: 'changes' }), ['$.reason: required when verdict="changes"']);
  assert.deepEqual(validate(s, { verdict: 'changes', reason: 'r' }), []);
  assert.deepEqual(validate(s, { verdict: 'ok' }), []);
});

test('x-forbidden-if', () => {
  const s = obj({ 'x-forbidden-if': [{ if: { verdict: 'ok' }, fields: ['reason'] }] });
  assert.deepEqual(validate(s, { verdict: 'ok', reason: 'r' }), ['$.reason: forbidden when verdict="ok"']);
  assert.deepEqual(validate(s, { verdict: 'ok' }), []);
  assert.deepEqual(validate(s, { verdict: 'changes', reason: 'r' }), []);
});

test('x-min-items-if', () => {
  const s = obj({ 'x-min-items-if': [{ if: { size: 'L' }, field: 'risks', min: 2 }] });
  assert.deepEqual(validate(s, { size: 'L', risks: ['a'] }), ['$.risks: at least 2 item(s) when size="L"']);
  assert.deepEqual(validate(s, { size: 'L' }), ['$.risks: at least 2 item(s) when size="L"']);
  assert.deepEqual(validate(s, { size: 'L', risks: ['a', 'b'] }), []);
  assert.deepEqual(validate(s, { size: 'S', risks: [] }), []);
});

test('x-const-if', () => {
  const s = obj({ 'x-const-if': [{ if: { verdict: 'ok' }, field: 'blocking', const: 0 }] });
  assert.deepEqual(validate(s, { verdict: 'ok', blocking: 2 }), ['$.blocking: must be 0 when verdict="ok"']);
  assert.deepEqual(validate(s, { verdict: 'ok', blocking: 0 }), []);
  assert.deepEqual(validate(s, { verdict: 'changes', blocking: 2 }), []);
});

test('x-one-of-required', () => {
  const s = obj({ 'x-one-of-required': [{ fields: ['pr', 'issue'] }, { fields: ['a', 'b'], if: { kind: 'x' } }] });
  assert.deepEqual(validate(s, { pr: 1 }), []);
  assert.deepEqual(validate(s, {}), ['$: exactly one of pr, issue (got 0)']);
  assert.deepEqual(validate(s, { pr: 1, issue: 2 }), ['$: exactly one of pr, issue (got 2)']);
  assert.deepEqual(validate(s, { pr: 1, kind: 'x' }), ['$: exactly one of a, b (got 0) when kind="x"']);
  assert.deepEqual(validate(s, { pr: 1, kind: 'y' }), []);
});

test('x-dod-if', () => {
  const s = { 'x-dod': ['tests'], 'x-dod-if': [{ if: { size: 'L' }, items: ['docs'] }] };
  assert.deepEqual(dodErrors(s, { size: 'L', dod: { tests: true } }, 'k'), [
    '$.dod.docs: missing from the Definition of Done of k when size="L"',
  ]);
  assert.deepEqual(dodErrors(s, { size: 'L', dod: { tests: true, docs: true } }, 'k'), []);
  assert.deepEqual(dodErrors(s, { size: 'S', dod: { tests: true } }, 'k'), []);
  assert.deepEqual(dodErrors(s, { size: 'S', dod: {} }, 'k'), [
    '$.dod.tests: missing from the Definition of Done of k',
  ]);
});

test('oneOf by discriminator', () => {
  const msg = {
    type: 'object',
    'x-discriminator': 'type',
    oneOf: [
      {
        additionalProperties: false,
        required: ['to'],
        properties: { type: { const: 'up' }, to: { type: 'string' }, text: { type: 'string' } },
      },
      {
        additionalProperties: false,
        required: ['action'],
        properties: { type: { enum: ['down', 'act'] }, action: { type: 'string' } },
      },
    ],
  };
  assert.deepEqual(validate(msg, { type: 'up', to: 'mel', action: 'merge' }), [
    '$.action: unknown field (allowed: type, to, text)',
  ]);
  assert.deepEqual(validate(msg, { type: 'up', to: 'mel' }), []);
  assert.deepEqual(validate(msg, { type: 'act', action: 'merge' }), []);
  assert.deepEqual(validate(msg, { type: 'act' }), ['$.action: required']); // only the chosen branch applies
  assert.deepEqual(validate(msg, { type: 'side' }), ['$.type: one of up, down, act (got "side")']);
  assert.deepEqual(validate(msg, {}), ['$.type: one of up, down, act (got nothing)']);
  assert.deepEqual(validate({ oneOf: [{}] }, {}), ['$: invalid schema: oneOf requires x-discriminator']);
});

test('oneOf: a closed node knows the fields of an open branch, a closed branch is the whole list, no error twice', () => {
  const branches = (closed) => [
    {
      ...(closed ? { additionalProperties: false } : {}),
      properties: { type: { const: 'fire' }, action: { type: 'string', minLength: 3 } },
    },
  ];
  // closed node, field only in the branch: accepted and validated by the branch
  const closedNode = {
    type: 'object',
    additionalProperties: false,
    'x-discriminator': 'type',
    properties: { type: { type: 'string' }, ref: { type: 'string' } },
    oneOf: branches(false),
  };
  assert.deepEqual(validate(closedNode, { type: 'fire', action: 'do it', ref: '#5' }), []);
  assert.deepEqual(validate(closedNode, { type: 'fire', action: 'x' }), ['$.action: empty or too short (minimum 3)']);
  assert.deepEqual(validate(closedNode, { type: 'fire', other: 1 }), [
    '$.other: unknown field (allowed: type, ref, action)',
  ]);
  // no branch chosen: only the discriminator error, the branch fields do not become "unknown"
  assert.deepEqual(validate(closedNode, { type: 'nothing', action: 'do it' }), ['$.type: one of fire (got "nothing")']);
  // a closed branch is the full list: a field only on the node is refused by the branch, once
  const closedBranch = { ...closedNode, oneOf: branches(true) };
  assert.deepEqual(validate(closedBranch, { type: 'fire', action: 'do it' }), []);
  assert.deepEqual(validate(closedBranch, { type: 'fire', action: 'do it', ref: '#5' }), [
    '$.ref: unknown field (allowed: type, action)',
  ]);
  // the drafts' style (the node declares every field, each closed branch lists its own): the branch restricts, and a
  // field declared in both gives the error once
  const draft = {
    type: 'object',
    additionalProperties: false,
    'x-discriminator': 'type',
    properties: { type: { type: 'string' }, action: { type: 'string', minLength: 3 }, text: { type: 'string' } },
    oneOf: [
      ...branches(true),
      { additionalProperties: false, properties: { type: { const: 'up' }, text: { type: 'string' } } },
    ],
  };
  assert.deepEqual(validate(draft, { type: 'fire', action: 'x' }), ['$.action: empty or too short (minimum 3)']);
  assert.deepEqual(validate(draft, { type: 'up', text: 'ok', action: 'merge' }), [
    '$.action: unknown field (allowed: type, text)',
  ]);
});
