// F4.10 (U): the anatomy of the team's skills, in the skill-creator layout (SKILL.md, references/, assets/, scripts/, agents/) and with
//   test cases in the format `claude plugin eval` reads: evals/<case>/prompt.md (settings block + the request), case.yaml
//   (schema_version, name, expected_outcome) and graders/ (one assertion per file). ≥ 2 cases, at least one with what it must NOT do;
//   the role catalog's behaviors covered by behavior-<id> tags · README.md for humans · references/, assets/ and
//   scripts/ cited in SKILL.md exist · delivery template validates against the contract · every script has a test · subagent (agents/) with
//   its reason in SKILL.md. check-paths verifies the links between files.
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
// <skill>-workspace/ next to the skill holds the skill-creator results (outside git): it is not a skill.
const isWorkspace = (d) => basename(d).endsWith('-workspace');
// Each skill lives in the folder of the role that uses it, without a link: each one's role = the folder it is in.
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
// The settings block at the top (between the first two ---) and the rest; only plain keys and [a, b] lists (the cases' format).
const front = (text) => {
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  if (!m) {
    return null;
  }
  const keys = {};
  for (const line of m[1].split('\n')) {
    const kv = /^([a-z_]+):\s*(.*)$/.exec(line);
    assert.ok(kv, `line out of format in the settings block: ${line}`);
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
// case.yaml: schema_version and name on one line, expected_outcome as a | block (the indented text below).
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
// A skill's cases: { name, tags, prompt, expected, graders }, checking each file's format.
const casesOf = (d) =>
  dirsOf(join(d, 'evals')).map((c) => {
    const name = basename(c);
    assert.match(name, /^[a-z][a-z0-9-]*$/, `case name out of pattern: ${name}`);
    assert.ok(!RESERVED.includes(name), `reserved case name: ${name}`);
    const p = front(readFileSync(join(c, 'prompt.md'), 'utf8'));
    assert.ok(p, `${name}/prompt.md has no settings block`);
    for (const k of Object.keys(p.keys)) {
      assert.ok(SETTINGS.includes(k), `${name}/prompt.md: unknown setting ${k}`);
    }
    assert.ok(
      Array.isArray(p.keys.tags) && p.keys.tags.includes('skill-creator'),
      `${name}/prompt.md lacks the skill-creator tag`,
    );
    assert.ok(p.body.trim(), `${name}/prompt.md has no request`);
    const y = caseYaml(readFileSync(join(c, 'case.yaml'), 'utf8'));
    assert.equal(y.schema_version, '"1.1"', `${name}/case.yaml: schema_version "1.1", in quotes`);
    assert.equal(y.name, name, `${name}/case.yaml: name differs from the folder`);
    assert.ok(y.expected_outcome, `${name}/case.yaml has no expected_outcome`);
    const graders = files(c, 'graders').filter((f) => f.endsWith('.md'));
    assert.ok(graders.length >= 1, `${name} has no grader`);
    for (const g of graders) {
      const gf = front(readFileSync(join(c, 'graders', g), 'utf8'));
      assert.ok(gf && gf.keys.type && gf.body.trim(), `${name}/graders/${g} out of format`);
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
    assert.ok(existsSync(join(d, 'README.md')), 'README.md missing');
    assert.match(
      readFileSync(join(d, 'SKILL.md'), 'utf8'),
      new RegExp(`^---\\nname: ${name}\\ndescription: .+\\n`),
      'frontmatter',
    );
    assert.ok(!existsSync(join(d, 'evals', 'evals.json')), 'evals.json is the old format: cases go in folders');
    assert.ok(!existsSync(join(d, 'templates')), 'templates/ becomes assets/');
    const cases = casesOf(d);
    assert.ok(cases.length >= 2, 'fewer than 2 cases');
    assert.ok(
      cases.some((c) => /\b(NOT|NÃO|never|nunca)\b/.test(c.expected)),
      'no case says what it must NOT do',
    );
    const text = ['SKILL.md', 'README.md']
      .filter((f) => existsSync(join(d, f)))
      .map((f) => readFileSync(join(d, f), 'utf8'))
      .join('\n');
    for (const m of text.matchAll(/\b((?:references|assets|scripts|agents)\/[\w.-]+)/g)) {
      assert.ok(existsSync(join(d, m[1])), `cited but missing: ${m[1]}`);
    }
    for (const t of files(d, 'assets').filter((f) => f.endsWith('.json'))) {
      const j = JSON.parse(readFileSync(join(d, 'assets', t), 'utf8'));
      if (j.kind) {
        const r = checkDelivery(j);
        assert.deepEqual(r.errors, [], t);
      }
    }
    for (const s of files(d, 'scripts').filter((f) => !/\.test\./.test(f))) {
      assert.ok(files(d, 'scripts').includes(s.replace(/\.(m?js|sh)$/, '.test.mjs')), `scripts/${s} has no test`);
    }
    // The new pieces serve both teams and go into the new session profile: none of the tmux team's terms (F4.3).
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
        `agents/${a} has no reason in SKILL.md`,
      );
    }
  });
}

test('F4.10: the eval scenarios of the skills cover every behavior of the catalog (the judge has no skill)', () => {
  const cat = JSON.parse(readFileSync(join(TEAM, 'evals', 'catalog.json'), 'utf8')).behaviors.filter(
    (b) => b.role !== 'judge',
  );
  const known = new Set(cat.map((b) => b.id));
  const covered = new Map(); // behavior → roles whose skills cover it
  for (const [d, role] of skills) {
    for (const c of casesOf(d)) {
      for (const b of c.behaviors) {
        assert.ok(known.has(b), `${c.name}: behavior not in the catalog: ${b}`);
        (covered.get(b) || covered.set(b, new Set()).get(b)).add(role);
      }
    }
  }
  const miss = cat
    .filter((b) => !(covered.get(b.id) && (b.role === 'common' || covered.get(b.id).has(b.role))))
    .map((b) => `${b.role}/${b.id}`);
  assert.deepEqual(miss, []);
});
