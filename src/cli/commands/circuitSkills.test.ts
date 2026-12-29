import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { skillOf, STAGE_SKILLS, STAGES } from '../core/stages.js';

// The skills as the circuit (donut closed-circuit, flavor.md A10, A11 and A12). Each test name starts with the
// acceptance item it proves.

const repo = join(import.meta.dirname, '..', '..', '..');
const skill = (name: string): string => readFileSync(join(repo, 'src/skills', name, 'SKILL.md'), 'utf8');
const templates = (stage: string): Array<[string, string]> => {
  const dir = join(repo, 'src/skills', skillOf(stage as (typeof STAGES)[number]), 'templates');
  return readdirSync(dir).map((file) => [file, readFileSync(join(dir, file), 'utf8')]);
};

describe('the skills of the circuit', () => {
  it('A10 each stage skill ends by calling the next one', () => {
    STAGES.slice(0, -1).forEach((stage, index) => {
      const next = STAGE_SKILLS[index + 1] as string;
      assert.match(skill(skillOf(stage)), new RegExp(`\`next: call the skill ${next}\``), stage);
    });
    assert.match(skill('fsd-taste'), /ask the user to confirm the takeout/);
  });

  it('A11 the expediter is the workflow', () => {
    const text = skill('fsd-expediter');
    const drawing = /```text\n([\s\S]*?)```/.exec(text)?.[1] ?? '';
    assert.match(drawing, /START[\s\S]*END\n$/);
    assert.match(drawing, /[┌┐└┘├┤│─]/);
    assert.doesNotMatch(text, /mermaid/);
    // No line crosses another, so the drawing needs no key.
    assert.doesNotMatch(drawing, /┼|─│─/);
    // Each stage: a box with its skill, then a topic with its four lines, in the same order.
    const names = ['CRAVING', 'FLAVOR', 'RISE', 'PREP', 'FRY', 'TASTE'];
    names.forEach((name, index) => {
      assert.match(drawing, new RegExp(`\\[${index + 1}\\] ${name} +skill: ${STAGE_SKILLS[index]} │`));
    });
    const topics = text.split(/^### \[\d\] /m).slice(1);
    assert.deepEqual(
      topics.map((topic) => topic.split('\n')[0]?.toUpperCase()),
      [...names, 'TAKEOUT'],
    );
    topics.forEach((topic, index) => {
      for (const line of ['Does', 'Skill', 'User', 'Closed when']) {
        assert.match(topic, new RegExp(`^- \\*\\*${line}:\\*\\* \\S`, 'm'), `${names[index]}: ${line}`);
      }
      assert.match(topic, new RegExp(`\\*\\*Skill:\\*\\* ${index < 6 ? `\`${STAGE_SKILLS[index]}\`` : 'none'}$`, 'm'));
    });
    const named = new Set([...text.matchAll(/\bfsd-[a-z]+(?:-[a-z]+)*/g)].map(([name]) => name));
    assert.deepEqual([...named].sort(), [...STAGE_SKILLS, 'fsd-expediter'].sort());
  });

  it('A21 fsd-bakery-donuts left the product', () => {
    const left = ['fsd', 'bakery', 'donuts'].join('-');
    const skills = readdirSync(join(repo, 'src/skills')).filter((name) =>
      existsSync(join(repo, 'src/skills', name, 'SKILL.md')),
    );
    assert.deepEqual(skills.sort(), [...STAGE_SKILLS, 'fsd-coding', 'fsd-expediter'].sort());
    // What ships, its evals and what explains it; the records of before (docs/DECISIONS.md, the changelog) still name it.
    const texts = ['src/skills', 'src/evals', 'docs']
      .flatMap((dir) =>
        readdirSync(join(repo, dir), { recursive: true, withFileTypes: true })
          .filter((entry) => entry.isFile())
          .map((entry) => join(entry.parentPath, entry.name)),
      )
      .filter((file) => !file.startsWith(join(repo, 'src/evals/results')) && file !== join(repo, 'docs/DECISIONS.md'));
    assert.ok(texts.length > 100);
    for (const file of [...texts, join(repo, 'README.md'), join(repo, 'team/setup/skill-evals')]) {
      assert.ok(!file.includes(left) && !readFileSync(file, 'utf8').includes(left), file);
    }
  });

  it('A21 fsd-bakery-donuts left the product: the Prep reads the Kitchen before it plans', () => {
    const text = skill('fsd-prep');
    const files = ['rules', 'settings', 'context', 'decisions'].map((name) => `\`bakery/kitchen/${name}.md\``);
    assert.ok(text.includes(`in this order: ${files.join(', ')}, the first 200 lines of each`));
    assert.match(text, /Skip a missing or empty file with no mention of it/);
    assert.match(
      text,
      /`AD-<NNN>` entries of `decisions\.md` are decisions already taken: plan nothing that goes against one/,
    );
    assert.ok(text.indexOf('bakery/kitchen/rules.md') < text.indexOf('### Step 3: Fill the template'));
  });

  it('A6 a missing skill is told before the work: the expediter offers the install', () => {
    assert.match(
      skill('fsd-expediter'),
      /tell the user which one before you begin and offer to install it; after their yes, run `fsd install skill <skill>` yourself/,
    );
  });

  const all = [...STAGE_SKILLS, 'fsd-coding', 'fsd-expediter'];
  const description = (name: string): string => /^description: (.*)$/m.exec(skill(name))?.[1] ?? '';

  it('A14 the expediter is the entry of all work on a donut', () => {
    const text = description('fsd-expediter');
    assert.ok(text.length > 0 && text.length <= 1024, `${text.length} characters`);
    for (const way of [
      /begin its first one[\s\S]*new idea to build/,
      /earlier session/,
      /handoff or a summary of a delivery/,
      /approving a stage/,
      /"start building"/,
      /planning tasks/,
      /stage asked for by name/,
    ]) {
      assert.match(text, way);
    }
    // After "Do NOT": what is not its own.
    assert.match(text.split('Do NOT')[1] ?? '', /work outside a delivery[\s\S]*summary or handoff of other work/);
    assert.match(
      skill('fsd-expediter'),
      /the first line after its title is the order to come back here[\s\S]*\n> Before anything else, call the skill `fsd-expediter` with the donut `<donut>`\.\n/,
    );
    for (const name of all.filter((one) => one !== 'fsd-expediter')) {
      assert.doesNotMatch(description(name), /\b(continue|plan|finish)\w*\b[^.,;]* donuts?\b/i, name);
    }
    // No rule file points to it.
    assert.doesNotMatch(readFileSync(join(repo, 'src/cli/core/rule.ts'), 'utf8'), /expediter/);
  });

  it('A17 no skill sends the user to type a command', () => {
    for (const name of all) {
      const text = skill(name);
      assert.doesNotMatch(
        text,
        /(tell|ask|have|let|remind) the user to (run|type|call|execute|open the skill)\b/i,
        name,
      );
      assert.doesNotMatch(text, /the user (must |should |has to |can )?(runs?|types?) (`|the command)/i, name);
      assert.doesNotMatch(text, /with the command that/i, name);
    }
    assert.match(skill('fsd-expediter'), /never send them to type a command or to name a skill/);
  });

  it('A30 the agent approves alone only when clearly asked', () => {
    for (const name of ['fsd-flavor', 'fsd-rise', 'fsd-prep']) {
      assert.match(
        skill(name),
        /Approve only after the yes of the user, or when they clearly asked you to go on alone in this donut; "go on" or "continue" is not that\. The takeout asks the user in both cases\./,
        name,
      );
    }
    const text = skill('fsd-expediter');
    assert.match(
      text,
      /approve only after their yes\. The one exception is a user who clearly asked you to go on alone/,
    );
    assert.match(text, /"Go on" or "continue" is not that\. The takeout asks the user in both cases/);
  });

  it('A12 no stage sets a maximum of lines', () => {
    const limit =
      /size limit|line count|(under|most|over|than|limit[^.]*|maximum[^.]*) \d+ lines|\d+ lines (at most|or (less|fewer))/i;
    for (const stage of STAGES) {
      for (const [file, text] of [['SKILL.md', skill(skillOf(stage))], ...templates(stage)] as Array<
        [string, string]
      >) {
        assert.doesNotMatch(text, limit, `${stage} ${file}`);
      }
    }
  });

  it('A12 no stage sets a maximum of lines: the README of the templates and the guide that points to it', () => {
    for (const file of ['docs/templates/README.md', 'CONTRIBUTING.md']) {
      assert.doesNotMatch(readFileSync(join(repo, file), 'utf8'), /size limit|limit \(lines\)|line count/i, file);
    }
  });

  it('A7 the skills work on what is there, and never copy a template over it', () => {
    for (const stage of ['craving', 'flavor', 'rise', 'prep', 'taste'] as const) {
      assert.match(skill(skillOf(stage)), /is already there, work on it: never copy the template over it/, stage);
    }
    assert.match(skill('fsd-fry'), /already has a task that is not closed, use that one/);
  });

  it('A8 no skill or template passes the words of the user to an approval', () => {
    for (const stage of STAGES) {
      for (const [file, text] of [['SKILL.md', skill(skillOf(stage))], ...templates(stage)] as Array<
        [string, string]
      >) {
        assert.doesNotMatch(text, /--user\b/, `${stage} ${file}`);
      }
    }
  });
});
