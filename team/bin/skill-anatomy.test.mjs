// F4.10 (U): a anatomia das skills do time, no padrão do skill-creator (SKILL.md, references/, assets/, scripts/, agents/) e com os
//   casos de teste no formato que o `claude plugin eval` lê: evals/<caso>/prompt.md (bloco de ajustes + o pedido), case.yaml
//   (schema_version, name, expected_outcome) e graders/ (uma afirmação por arquivo). ≥ 2 casos, ao menos um com o que NÃO pode fazer;
//   os comportamentos do catálogo do papel cobertos pelas tags behavior-<id> · README.md para humanos · references/, assets/ e
//   scripts/ citados no SKILL.md existem · modelo de entrega valida no contrato · cada script tem teste · subagente (agents/) com o
//   motivo no SKILL.md. Os links entre arquivos o check-paths confere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDelivery } from './fsd-contract.mjs';

const TEAM = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROLES = ['kevin', 'mel', 'stuart', 'bob'];
const dirsOf = (p) =>
  existsSync(p)
    ? readdirSync(p)
        .map((d) => join(p, d))
        .filter((d) => statSync(d).isDirectory())
    : [];
// <skill>-workspace/ ao lado da skill guarda os resultados do skill-creator (fora do git): não é skill.
const isWorkspace = (d) => basename(d).endsWith('-workspace');
// Cada skill mora na pasta do papel que a usa, sem link: o papel de cada uma = a pasta onde está.
const skills = new Map();
for (const r of ROLES) {
  for (const d of dirsOf(join(TEAM, 'agents', r, 'claude', 'skills')).filter((d) => !isWorkspace(d))) {
    skills.set(d, r);
  }
}
const files = (d, sub) => (existsSync(join(d, sub)) ? readdirSync(join(d, sub)) : []);
const walk = (p) =>
  existsSync(p)
    ? readdirSync(p).flatMap((f) => (statSync(join(p, f)).isDirectory() ? walk(join(p, f)) : [join(p, f)]))
    : [];
// O bloco de ajustes no topo (entre os dois primeiros ---) e o resto; só chaves simples e listas [a, b] (o formato dos casos).
const front = (text) => {
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  if (!m) {
    return null;
  }
  const keys = {};
  for (const line of m[1].split('\n')) {
    const kv = /^([a-z_]+):\s*(.*)$/.exec(line);
    assert.ok(kv, `linha fora do formato no bloco de ajustes: ${line}`);
    const v = kv[2].trim();
    keys[kv[1]] = /^\[.*\]$/.test(v)
      ? v
          .slice(1, -1)
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean)
      : v;
  }
  return { keys, body: m[2] };
};
// case.yaml: schema_version e name numa linha, expected_outcome em bloco | (o texto indentado abaixo).
const caseYaml = (text) => {
  const out = {};
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const kv = /^([a-z_]+):\s*(.*)$/.exec(lines[i]);
    if (!kv) {
      continue;
    }
    if (kv[2] === '|') {
      const block = [];
      while (i + 1 < lines.length && /^ {2}|^$/.test(lines[i + 1])) {
        block.push(lines[++i].slice(2));
      }
      out[kv[1]] = block.join('\n').trim();
    } else {
      out[kv[1]] = kv[2].trim();
    }
  }
  return out;
};
const SETTINGS = ['tags', 'max_turns', 'timeout_seconds', 'allowed_tools'];
const RESERVED = ['results', 'mocks', 'node_modules', 'files', 'true', 'false', 'null'];
// Os casos de uma skill: { name, tags, prompt, expected, graders }, conferindo o formato de cada arquivo.
const casesOf = (d) =>
  dirsOf(join(d, 'evals')).map((c) => {
    const name = basename(c);
    assert.match(name, /^[a-z][a-z0-9-]*$/, `nome de caso fora do padrão: ${name}`);
    assert.ok(!RESERVED.includes(name), `nome de caso reservado: ${name}`);
    const p = front(readFileSync(join(c, 'prompt.md'), 'utf8'));
    assert.ok(p, `${name}/prompt.md sem o bloco de ajustes`);
    for (const k of Object.keys(p.keys)) {
      assert.ok(SETTINGS.includes(k), `${name}/prompt.md: ajuste desconhecido ${k}`);
    }
    assert.ok(
      Array.isArray(p.keys.tags) && p.keys.tags.includes('skill-creator'),
      `${name}/prompt.md sem a tag skill-creator`,
    );
    assert.ok(p.body.trim(), `${name}/prompt.md sem o pedido`);
    const y = caseYaml(readFileSync(join(c, 'case.yaml'), 'utf8'));
    assert.equal(y.schema_version, '"1.1"', `${name}/case.yaml: schema_version "1.1", entre aspas`);
    assert.equal(y.name, name, `${name}/case.yaml: name diferente da pasta`);
    assert.ok(y.expected_outcome, `${name}/case.yaml sem expected_outcome`);
    const graders = files(c, 'graders').filter((f) => f.endsWith('.md'));
    assert.ok(graders.length >= 1, `${name} sem grader`);
    for (const g of graders) {
      const gf = front(readFileSync(join(c, 'graders', g), 'utf8'));
      assert.ok(gf && gf.keys.type && gf.body.trim(), `${name}/graders/${g} fora do formato`);
    }
    return {
      name,
      tags: p.keys.tags,
      expected: y.expected_outcome,
      behaviors: p.keys.tags.filter((t) => t.startsWith('behavior-')).map((t) => t.slice('behavior-'.length)),
    };
  });

for (const [d] of skills) {
  const name = basename(d);
  const rel = d.slice(TEAM.length + 1);
  test(`F4.10 ${rel}: README, test cases and the files the SKILL.md cites`, () => {
    assert.ok(existsSync(join(d, 'README.md')), 'falta README.md');
    assert.match(
      readFileSync(join(d, 'SKILL.md'), 'utf8'),
      new RegExp(`^---\\nname: ${name}\\ndescription: .+\\n`),
      'frontmatter',
    );
    assert.ok(!existsSync(join(d, 'evals', 'evals.json')), 'evals.json do formato antigo: os casos vão em pastas');
    assert.ok(!existsSync(join(d, 'templates')), 'templates/ vira assets/');
    const cases = casesOf(d);
    assert.ok(cases.length >= 2, 'menos de 2 casos');
    assert.ok(
      cases.some((c) => /\b(NOT|NÃO|never|nunca)\b/.test(c.expected)),
      'nenhum caso diz o que NÃO pode fazer',
    );
    const text = ['SKILL.md', 'README.md']
      .filter((f) => existsSync(join(d, f)))
      .map((f) => readFileSync(join(d, f), 'utf8'))
      .join('\n');
    for (const m of text.matchAll(/\b((?:references|assets|scripts|agents)\/[\w.-]+)/g)) {
      assert.ok(existsSync(join(d, m[1])), `citado e ausente: ${m[1]}`);
    }
    for (const t of files(d, 'assets').filter((f) => f.endsWith('.json'))) {
      const j = JSON.parse(readFileSync(join(d, 'assets', t), 'utf8'));
      if (j.kind) {
        const r = checkDelivery(j);
        assert.deepEqual(r.errors, [], t);
      }
    }
    for (const s of files(d, 'scripts').filter((f) => !/\.test\./.test(f))) {
      assert.ok(files(d, 'scripts').includes(s.replace(/\.(m?js|sh)$/, '.test.mjs')), `scripts/${s} sem teste`);
    }
    // As peças novas servem aos dois times e vão para o perfil da sessão nova: nada dos termos do time no tmux (F4.3).
    const OLD = /fsd-restart|fsd-wait|fsd-notify|\bMonitor\b|\[fsd-aviso|fsd-merge/;
    for (const sub of ['references', 'assets', 'evals']) {
      for (const f of walk(join(d, sub))) {
        assert.doesNotMatch(readFileSync(f, 'utf8'), OLD, f.slice(d.length + 1));
      }
    }
    assert.doesNotMatch(readFileSync(join(d, 'README.md'), 'utf8'), OLD, 'README.md');
    const skill = readFileSync(join(d, 'SKILL.md'), 'utf8');
    for (const a of files(d, 'agents')) {
      assert.match(
        skill,
        new RegExp(`agents/${a.replace('.', '\\.')}[^\\n]*(porque|because|para|to )`, 'i'),
        `agents/${a} sem motivo no SKILL.md`,
      );
    }
  });
}

test('F4.10: the eval scenarios of the skills cover every behavior of the catalog (the judge has no skill)', () => {
  const cat = JSON.parse(readFileSync(join(TEAM, 'evals', 'catalog.json'), 'utf8')).behaviors.filter(
    (b) => b.role !== 'judge',
  );
  const known = new Set(cat.map((b) => b.id));
  const covered = new Map(); // comportamento → papéis cujas skills o cobrem
  for (const [d, role] of skills) {
    for (const c of casesOf(d)) {
      for (const b of c.behaviors) {
        assert.ok(known.has(b), `${c.name}: comportamento fora do catálogo: ${b}`);
        (covered.get(b) || covered.set(b, new Set()).get(b)).add(role);
      }
    }
  }
  const miss = cat
    .filter((b) => !(covered.get(b.id) && (b.role === 'common' || covered.get(b.id).has(b.role))))
    .map((b) => `${b.role}/${b.id}`);
  assert.deepEqual(miss, []);
});
