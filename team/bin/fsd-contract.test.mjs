// F3.7: cada schema tem exemplo válido e inválidos (T3.7.1); Definition of Done por tipo (T3.7.4); rastreabilidade do aceite
// (T3.7.5); fsd-entrega grava só a válida e devolve o erro (T3.7.2).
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
  assert.deepEqual(KINDS(), ['arquitetura', 'entrega-codigo', 'mensagem', 'qa', 'revisao', 'triagem', 'veredito']));

for (const k of ['arquitetura', 'entrega-codigo', 'mensagem', 'qa', 'revisao', 'triagem', 'veredito']) {
  test(`${k}: the valid example passes, each invalid one fails with its reason`, () => {
    const all = ex(k);
    const valid = all.filter((x) => x.f === 'valid.json'),
      bad = all.filter((x) => x.f.startsWith('invalid-'));
    assert.equal(valid.length, 1);
    assert.ok(bad.length >= 2, `${k}: pelo menos 2 inválidos`);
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
  for (const k of ['triagem', 'arquitetura', 'revisao', 'entrega-codigo', 'qa']) {
    const s = loadSchema(k);
    assert.ok(s['x-dod'].length >= 3, k);
    const v = ex(k).find((x) => x.f === 'valid.json').j;
    for (const item of s['x-dod']) {
      const c = structuredClone(v);
      delete c.dod[item];
      assert.ok(
        checkDelivery(c).errors.some((e) => e.includes(`dod.${item}`)),
        `${k} sem ${item}`,
      );
    }
  }
  const lists = ['triagem', 'arquitetura', 'revisao', 'entrega-codigo', 'qa'].map((k) => loadSchema(k)['x-dod'].join());
  assert.equal(new Set(lists).size, lists.length); // cada tipo tem a sua lista
});

test('Stuart says what changed in the wizard when the delivery or the branch touches src/cli/wizard/ or src/cli/ui/', () => {
  const v = ex('entrega-codigo').find((x) => x.f === 'valid.json').j;
  assert.deepEqual(checkDelivery(v).errors, []);
  for (const f of ['src/cli/ui/screens/Done.tsx', './src/cli/wizard/steps.ts']) {
    assert.match(
      checkDelivery({ ...v, files: [f] }).errors.join(),
      /\$\.wizard: obrigatório porque a entrega muda src\/cli/,
    );
    assert.match(checkDelivery(v, { changed: [f] }).errors.join(), /\$\.wizard: obrigatório/); // o diff do branch conta
    assert.deepEqual(checkDelivery({ ...v, files: [f], wizard: 'Esc no passo 2 volta ao passo 1.' }).errors, []);
  }
  assert.deepEqual(checkDelivery(v, { changed: ['src/cli/core/fs.ts', 'src/cli/wizardy.ts'] }).errors, []);
  assert.match(checkDelivery({ ...v, wizard: 'curto' }).errors.join(), /wizard/); // minLength
});

test('traceability: Stuart and Bob cite every numbered item of the card acceptance', () => {
  for (const k of ['entrega-codigo', 'qa']) {
    const v = ex(k).find((x) => x.f === 'valid.json').j; // cita os itens 1 e 2
    assert.deepEqual(checkDelivery(v, { acceptance: 2 }).errors, []);
    assert.match(checkDelivery(v, { acceptance: 3 }).errors.join(), /falta o item 3/);
    assert.match(checkDelivery(v, { acceptance: 1 }).errors.join(), /item 2 não existe/);
  }
});

test('the verdict contract is the judge schema; every task kind of decide() has a contract', () => {
  const s = loadSchema('veredito');
  for (const [k, v] of Object.entries(JUDGE_SCHEMA.properties)) {
    assert.deepEqual(s.properties[k], v, k);
  }
  const kinds = Object.values(TASK_OF)
    .flat()
    .map((t) => (t.kind === 'correcao' ? 'entrega-codigo' : t.kind));
  for (const k of kinds) {
    assert.ok(KINDS().includes(k), k);
  }
});

test('validate: unknown kind, wrong type and extra fields are reported', () => {
  assert.match(checkDelivery({ kind: 'nada' }).errors[0], /tipo desconhecido/);
  assert.deepEqual(validate({ type: 'integer' }, 1.5), ['$: esperava integer, veio number']);
  assert.match(
    validate({ type: 'object', additionalProperties: false, properties: {} }, { x: 1 })[0],
    /campo desconhecido/,
  );
});

const run = (args, state) =>
  spawnSync(join(BIN, 'fsd-entrega'), args, { env: { ...process.env, FSD_STATE: state }, encoding: 'utf8' });
test('fsd-entrega: valid → saved (0600); invalid → nothing saved, errors and the fix command; bad usage → 2', () => {
  const st = mkdtempSync(join(tmpdir(), 'ent-')),
    d = mkdtempSync(join(tmpdir(), 'entf-'));
  const good = join(d, 'good.json');
  writeFileSync(good, readFileSync(join(DIR, 'examples', 'entrega-codigo', 'valid.json')));
  const r = run([good, '--aceite', '2'], st);
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /válida →/);
  const saved = r.stdout.split('→ ')[1].trim();
  assert.ok(existsSync(saved));
  assert.ok(saved.startsWith(join(st, 'entregas', 'entrega-codigo')));
  const bad = join(d, 'bad.json');
  writeFileSync(
    bad,
    JSON.stringify(JSON.parse(readFileSync(join(DIR, 'examples', 'qa', 'invalid-sem-evidencia.json'), 'utf8')).data),
  );
  const b = run([bad], st);
  assert.equal(b.status, 1);
  assert.match(b.stdout, /entrega inválida.*card não anda/);
  assert.match(b.stdout, /evidence: obrigatório/);
  assert.match(b.stdout, /Corrija o arquivo e rode de novo: fsd-entrega/);
  assert.equal(existsSync(join(st, 'entregas', 'qa')), false);
  assert.equal(run([good, '--aceite', 'x'], st).status, 2);
  assert.equal(run([], st).status, 2);
  writeFileSync(join(d, 'nojson'), '{');
  assert.equal(run([join(d, 'nojson')], st).status, 1);
});

// #353: duas fases (entry/recorded) e as regras condicionais dos schemas novos.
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
  assert.deepEqual(validate(tray, entry), [
    '$.id: obrigatório',
    '$.steps[0].k: obrigatório',
    '$.steps[1].k: obrigatório',
  ]);
  const smuggled = { id: 'x', title: 't', steps: [{ do: 'a' }, { k: 2, do: 'b' }] };
  assert.deepEqual(validate(tray, smuggled, { phase: 'entry' }), [
    '$.id: preenchido pelo script, não envie',
    '$.steps[1].k: preenchido pelo script, não envie',
  ]);
  const recorded = { id: 'x', title: 't', steps: [{ k: 1, do: 'a' }] };
  assert.deepEqual(validate(tray, recorded, { phase: 'recorded' }), []);
  assert.deepEqual(validate(tray, { title: 't', steps: [] }, { phase: 'entry' }), []); // lista vazia: nada a recusar
  const nested = {
    type: 'object',
    'x-script': ['a[].b[].c'],
    properties: { a: { type: 'array', items: { type: 'object', properties: { b: { type: 'array' } } } } },
  };
  assert.deepEqual(validate(nested, { a: [{ b: [] }, { b: [{}, { c: 1 }] }] }, { phase: 'entry' }), [
    '$.a[1].b[1].c: preenchido pelo script, não envie',
  ]);
  assert.deepEqual(validate({ type: 'object', 'x-script': ['id', 3] }, { id: 'x' }, { phase: 'entry' }), [
    '$: schema inválido: x-script só aceita caminhos (string)',
  ]); // entrada que não é caminho: erro de schema, não exceção
  assert.deepEqual(validate({ type: 'integer' }, 'x', '$.n'), ['$.n: esperava integer, veio string']); // path em string
});

test('maxItems and maximum', () => {
  const steps = (n) => Array.from({ length: n }, (_, i) => ({ k: i + 1, do: 's' }));
  assert.deepEqual(validate(tray, { id: 'x', title: 't', steps: steps(7) }), []);
  assert.deepEqual(validate(tray, { id: 'x', title: 't', steps: steps(8) }), [
    '$.steps: no máximo 7 item(ns)',
    '$.steps[7].k: máximo 7',
  ]);
});

const obj = (extra) => ({ type: 'object', properties: {}, ...extra });
test('conditions: scalar is equal, list is belongs, f.length is the size, all keys hold, absent does not hold', () => {
  const r = obj({ 'x-required-if': [{ if: { type: ['up', 'down'], 'steps.length': 0 }, fields: ['why'] }] });
  assert.deepEqual(validate(r, { type: 'up', steps: [] }), [
    '$.why: obrigatório quando type="up"|"down" e steps.length=0',
  ]);
  assert.deepEqual(validate(r, { type: 'down', steps: [] }).length, 1);
  assert.deepEqual(validate(r, { type: 'side', steps: [] }), []); // não pertence
  assert.deepEqual(validate(r, { type: 'up', steps: [1] }), []); // tamanho diferente
  assert.deepEqual(validate(r, { type: 'up' }), []); // campo ausente: não vale
  assert.deepEqual(validate(obj({ 'x-required-if': [{ if: { a: 1 }, fields: ['b'] }] }), { a: '1' }), []); // escalar: ===
});

test('x-required-if', () => {
  const s = obj({ 'x-required-if': [{ if: { verdict: 'changes' }, fields: ['reason'] }] });
  assert.deepEqual(validate(s, { verdict: 'changes' }), ['$.reason: obrigatório quando verdict="changes"']);
  assert.deepEqual(validate(s, { verdict: 'changes', reason: 'r' }), []);
  assert.deepEqual(validate(s, { verdict: 'ok' }), []);
});

test('x-forbidden-if', () => {
  const s = obj({ 'x-forbidden-if': [{ if: { verdict: 'ok' }, fields: ['reason'] }] });
  assert.deepEqual(validate(s, { verdict: 'ok', reason: 'r' }), ['$.reason: proibido quando verdict="ok"']);
  assert.deepEqual(validate(s, { verdict: 'ok' }), []);
  assert.deepEqual(validate(s, { verdict: 'changes', reason: 'r' }), []);
});

test('x-min-items-if', () => {
  const s = obj({ 'x-min-items-if': [{ if: { size: 'L' }, field: 'risks', min: 2 }] });
  assert.deepEqual(validate(s, { size: 'L', risks: ['a'] }), ['$.risks: pelo menos 2 item(ns) quando size="L"']);
  assert.deepEqual(validate(s, { size: 'L' }), ['$.risks: pelo menos 2 item(ns) quando size="L"']);
  assert.deepEqual(validate(s, { size: 'L', risks: ['a', 'b'] }), []);
  assert.deepEqual(validate(s, { size: 'S', risks: [] }), []);
});

test('x-const-if', () => {
  const s = obj({ 'x-const-if': [{ if: { verdict: 'ok' }, field: 'blocking', const: 0 }] });
  assert.deepEqual(validate(s, { verdict: 'ok', blocking: 2 }), ['$.blocking: tem de ser 0 quando verdict="ok"']);
  assert.deepEqual(validate(s, { verdict: 'ok', blocking: 0 }), []);
  assert.deepEqual(validate(s, { verdict: 'changes', blocking: 2 }), []);
});

test('x-one-of-required', () => {
  const s = obj({ 'x-one-of-required': [{ fields: ['pr', 'issue'] }, { fields: ['a', 'b'], if: { kind: 'x' } }] });
  assert.deepEqual(validate(s, { pr: 1 }), []);
  assert.deepEqual(validate(s, {}), ['$: exatamente um de pr, issue (veio 0)']);
  assert.deepEqual(validate(s, { pr: 1, issue: 2 }), ['$: exatamente um de pr, issue (veio 2)']);
  assert.deepEqual(validate(s, { pr: 1, kind: 'x' }), ['$: exatamente um de a, b (veio 0) quando kind="x"']);
  assert.deepEqual(validate(s, { pr: 1, kind: 'y' }), []);
});

test('x-dod-if', () => {
  const s = { 'x-dod': ['tests'], 'x-dod-if': [{ if: { size: 'L' }, items: ['docs'] }] };
  assert.deepEqual(dodErrors(s, { size: 'L', dod: { tests: true } }, 'k'), [
    '$.dod.docs: falta na Definition of Done de k quando size="L"',
  ]);
  assert.deepEqual(dodErrors(s, { size: 'L', dod: { tests: true, docs: true } }, 'k'), []);
  assert.deepEqual(dodErrors(s, { size: 'S', dod: { tests: true } }, 'k'), []);
  assert.deepEqual(dodErrors(s, { size: 'S', dod: {} }, 'k'), ['$.dod.tests: falta na Definition of Done de k']);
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
    '$.action: campo desconhecido (permitidos: type, to, text)',
  ]);
  assert.deepEqual(validate(msg, { type: 'up', to: 'mel' }), []);
  assert.deepEqual(validate(msg, { type: 'act', action: 'merge' }), []);
  assert.deepEqual(validate(msg, { type: 'act' }), ['$.action: obrigatório']); // só o ramo escolhido vale
  assert.deepEqual(validate(msg, { type: 'side' }), ['$.type: um de up, down, act (veio "side")']);
  assert.deepEqual(validate(msg, {}), ['$.type: um de up, down, act (veio nada)']);
  assert.deepEqual(validate({ oneOf: [{}] }, {}), ['$: schema inválido: oneOf exige x-discriminator']);
});

test('oneOf: a closed node knows the fields of an open branch, a closed branch is the whole list, no error twice', () => {
  const branches = (closed) => [
    {
      ...(closed ? { additionalProperties: false } : {}),
      properties: { type: { const: 'fire' }, action: { type: 'string', minLength: 3 } },
    },
  ];
  // nó fechado, campo só no ramo: aceito e validado pelo ramo
  const closedNode = {
    type: 'object',
    additionalProperties: false,
    'x-discriminator': 'type',
    properties: { type: { type: 'string' }, ref: { type: 'string' } },
    oneOf: branches(false),
  };
  assert.deepEqual(validate(closedNode, { type: 'fire', action: 'do it', ref: '#5' }), []);
  assert.deepEqual(validate(closedNode, { type: 'fire', action: 'x' }), ['$.action: vazio ou curto demais (mínimo 3)']);
  assert.deepEqual(validate(closedNode, { type: 'fire', other: 1 }), [
    '$.other: campo desconhecido (permitidos: type, ref, action)',
  ]);
  // sem ramo escolhido: só o erro do discriminador, os campos dos ramos não viram "desconhecido"
  assert.deepEqual(validate(closedNode, { type: 'nada', action: 'do it' }), ['$.type: um de fire (veio "nada")']);
  // ramo fechado é a lista completa: campo só do nó é recusado pelo ramo, uma vez
  const closedBranch = { ...closedNode, oneOf: branches(true) };
  assert.deepEqual(validate(closedBranch, { type: 'fire', action: 'do it' }), []);
  assert.deepEqual(validate(closedBranch, { type: 'fire', action: 'do it', ref: '#5' }), [
    '$.ref: campo desconhecido (permitidos: type, action)',
  ]);
  // o estilo dos rascunhos (o nó declara todos os campos, cada ramo fechado lista os seus): o ramo restringe, e um campo
  // declarado nos dois dá o erro uma vez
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
  assert.deepEqual(validate(draft, { type: 'fire', action: 'x' }), ['$.action: vazio ou curto demais (mínimo 3)']);
  assert.deepEqual(validate(draft, { type: 'up', text: 'ok', action: 'merge' }), [
    '$.action: campo desconhecido (permitidos: type, text)',
  ]);
});
