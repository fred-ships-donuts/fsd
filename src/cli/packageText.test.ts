import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { RULE_FILE } from './core/rule.js';

// No text the product delivers mentions versioning, except the one rule
// (bakery/bench/the-user-owns-versioning/flavor.md A3). The package is made in a temporary folder: `dist/` is not touched.

const repo = join(import.meta.dirname, '..', '..');
const WORDS = /\b(commit\w*|staged|branch\w*|diffs?|repositor(y|ies)|dirty|tree|versioning|version control)\b/i;
const mentions = (text: string): boolean => WORDS.test(text) || /\bHEAD\b/.test(text);
// What a line of code may print: its string literals, without the name of the rule file.
const literals = (line: string): string[] =>
  /^\s*(\/\/|\*|\/\*)/.test(line)
    ? []
    : [...line.replaceAll(RULE_FILE, '').matchAll(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`?/g)].map(
        ([text]) => text,
      );

let base: string;
let packed: string[];
const read = (file: string): string => readFileSync(join(base, file), 'utf8');
const matches = (files: string[], found: (line: string) => boolean): string[] =>
  files.flatMap((file) =>
    read(file)
      .split('\n')
      .flatMap((line, at) => (found(line) ? [`${file}:${at + 1}: ${line.trim()}`] : [])),
  );

before(() => {
  base = mkdtempSync(join(tmpdir(), 'fsd-pack-'));
  for (const file of ['package.json', 'README.md', 'LICENSE', 'CHANGELOG.md']) {
    copyFileSync(join(repo, file), join(base, file));
  }
  cpSync(join(repo, 'src/skills'), join(base, 'src/skills'), { recursive: true });
  execFileSync(join(repo, 'node_modules/.bin/tsc'), ['-p', repo, '--outDir', join(base, 'dist')]);
  const out = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: base, encoding: 'utf8' });
  packed = (JSON.parse(out) as Array<{ files: Array<{ path: string }> }>)[0]!.files.map((file) => file.path);
});
after(() => rmSync(base, { recursive: true, force: true }));

describe('the text of the package', () => {
  it('A3 no text of the package mentions versioning', () => {
    assert.ok(packed.includes('dist/cli/core/rule.js') && packed.includes('README.md'));
    const letters = matches(
      packed.filter((file) => file !== 'LICENSE'),
      (line) => /git/i.test(line),
    );
    assert.equal(letters.length, 1, letters.join('\n'));
    assert.match(
      letters[0]!,
      /^dist\/cli\/core\/rule\.js:.*Never do versioning \(git\) on your own\. The user decides\./,
    );

    const texts = packed.filter((file) => file.startsWith('src/skills/') || file === 'README.md');
    assert.ok(texts.length > readdirSync(join(repo, 'src/skills')).length);
    assert.deepEqual(matches(texts, mentions), []);

    const code = packed.filter((file) => file.endsWith('.js') && file !== 'dist/cli/core/rule.js');
    assert.deepEqual(
      matches(code, (line) => literals(line).some(mentions)),
      [],
    );
  });

  it('A3 the help of every command mentions no versioning', () => {
    const help = (...args: string[]): string =>
      execFileSync(process.execPath, ['--import', import.meta.resolve('tsx'), join(repo, 'src/cli/fsd.ts'), ...args], {
        encoding: 'utf8',
      });
    const visit = (path: string[]): void => {
      const text = help(...path, '--help');
      assert.ok(!mentions(text) && !/git/i.test(text), `fsd ${path.join(' ')}\n${text}`);
      const commands = text.split(/^Commands:$/m)[1] ?? '';
      for (const [, name = ''] of commands.matchAll(/^ {2}([a-z][a-z-]*)/gm)) {
        if (name !== 'help') {
          visit([...path, name]);
        }
      }
    };
    visit([]);
  });
});
