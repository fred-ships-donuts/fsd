// The frontmatter of every SKILL.md, of the product (src/skills) and of the team (team/agents/*/claude/skills): valid YAML,
// a kebab-case name equal to the skill folder, a description of at most 1024 characters without < or >, and a body of at
// most 500 lines. A description with ": " left unquoted is invalid YAML, and the agent may lose the skill.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const REPO_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dirsOf = (p) =>
  existsSync(p)
    ? readdirSync(p)
        .map((d) => join(p, d))
        .filter((d) => statSync(d).isDirectory() && !basename(d).endsWith('-workspace'))
    : [];
const skillDirs = [
  ...dirsOf(join(REPO_DIR, 'src', 'skills')),
  ...dirsOf(join(REPO_DIR, 'team', 'agents')).flatMap((role) => dirsOf(join(role, 'claude', 'skills'))),
].filter((d) => existsSync(join(d, 'SKILL.md')));

test('every SKILL.md has a valid frontmatter: name = folder, description <= 1024 without <>, body <= 500 lines', () => {
  assert.ok(skillDirs.length > 10, 'skills found');
  const problems = [];
  for (const dir of skillDirs) {
    const file = join(dir, 'SKILL.md');
    const rel = file.slice(REPO_DIR.length + 1);
    const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(readFileSync(file, 'utf8'));
    if (!m) {
      problems.push(`${rel}: no frontmatter between --- lines`);
      continue;
    }
    let data;
    try {
      data = parse(m[1]);
    } catch (error) {
      problems.push(`${rel}: invalid YAML (${String(error.message).split('\n')[0]})`);
      continue;
    }
    if (typeof data?.name !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(data.name)) {
      problems.push(`${rel}: name is not kebab-case`);
    } else if (data.name !== basename(dir)) {
      problems.push(`${rel}: name ${data.name} differs from the folder ${basename(dir)}`);
    }
    if (typeof data?.description !== 'string' || data.description.trim() === '') {
      problems.push(`${rel}: description is missing`);
    } else {
      if (data.description.length > 1024) {
        problems.push(`${rel}: description has ${data.description.length} characters (at most 1024)`);
      }
      if (/[<>]/.test(data.description)) {
        problems.push(`${rel}: description has < or >`);
      }
    }
    const lines = m[2].split('\n').length;
    if (lines > 500) {
      problems.push(`${rel}: body has ${lines} lines (at most 500)`);
    }
  }
  assert.deepEqual(problems, []);
});

// The evals of the product skills (skill-creator format): the model's behavior that matters, checked by hand or by a
// runner; here only their shape, so a broken file is caught before anyone runs it.
test('every product skill has evals/evals.json: skill_name = folder, unique ids, a prompt and expectations', () => {
  const product = dirsOf(join(REPO_DIR, 'src', 'skills')).filter((d) => existsSync(join(d, 'SKILL.md')));
  assert.ok(product.length >= 8, 'product skills found');
  const problems = [];
  for (const dir of product) {
    const rel = `src/skills/${basename(dir)}/evals/evals.json`;
    const file = join(dir, 'evals', 'evals.json');
    if (!existsSync(file)) {
      problems.push(`${rel}: missing`);
      continue;
    }
    let data;
    try {
      data = JSON.parse(readFileSync(file, 'utf8'));
    } catch (error) {
      problems.push(`${rel}: invalid JSON (${error.message})`);
      continue;
    }
    if (data.skill_name !== basename(dir)) {
      problems.push(`${rel}: skill_name ${data.skill_name} differs from the folder`);
    }
    const evals = Array.isArray(data.evals) ? data.evals : [];
    if (evals.length === 0) {
      problems.push(`${rel}: no evals`);
    }
    const ids = evals.map((e) => e.id);
    if (new Set(ids).size !== ids.length || ids.some((id) => !Number.isInteger(id))) {
      problems.push(`${rel}: ids must be unique integers`);
    }
    for (const e of evals) {
      if (typeof e.prompt !== 'string' || e.prompt.trim() === '') {
        problems.push(`${rel}: eval ${e.id} has no prompt`);
      }
      if (!Array.isArray(e.expectations) || e.expectations.length === 0) {
        problems.push(`${rel}: eval ${e.id} has no expectations`);
      }
    }
  }
  assert.deepEqual(problems, []);
});
