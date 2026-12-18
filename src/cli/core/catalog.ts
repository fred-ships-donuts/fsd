import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { packageRoot } from './package.js';

// The skills shipped in the package: src/skills/<name>/SKILL.md.

/** Where the catalog is read from: `src/skills/` of the installed package, never the cwd. */
export const skillsSource = join(packageRoot, 'src', 'skills');

/** A skill of the catalog: its folder name, the folder, and the `metadata.version` of its frontmatter. */
export interface Skill {
  name: string;
  dir: string;
  version: string | undefined;
}

export function readFrontmatter(skillMd: string): { name: string | undefined; version: string | undefined } {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(skillMd)?.[1] ?? '';
  const name = /^name:\s*(\S+)\s*$/m.exec(block)?.[1];
  const metadata = /^metadata:\s*\r?\n((?:[ \t]+.*(?:\r?\n|$))*)/m.exec(block)?.[1] ?? '';
  const version = /^[ \t]+version:\s*["']?([^"'\s]+)["']?\s*$/m.exec(metadata)?.[1];
  return { name, version };
}

/**
 * The skills of the package: every folder of `src/skills/` that holds a `SKILL.md`, by name.
 *
 * @returns The skills, sorted by name; empty when the folder is missing.
 */
export function listSkills(): Skill[] {
  if (!existsSync(skillsSource)) {
    return [];
  }

  return readdirSync(skillsSource, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(skillsSource, entry.name, 'SKILL.md')))
    .map((entry) => {
      const dir = join(skillsSource, entry.name);
      const { version } = readFrontmatter(readFileSync(join(dir, 'SKILL.md'), 'utf8'));
      return { name: entry.name, dir, version };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function findSkill(name: string): Skill | undefined {
  return listSkills().find((skill) => skill.name === name);
}

/**
 * The catalog version of a skill.
 *
 * @param skill A skill of the catalog.
 * @returns Its `metadata.version`, or undefined when the frontmatter has none.
 */
export const skillVersion = (skill: Skill): string | undefined => skill.version;

// evals/ and README.md are authoring material, not part of an installed skill.
export const copyFilter = (source: string): boolean => {
  const name = basename(source);
  return name !== 'evals' && name !== 'README.md';
};
