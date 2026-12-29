import { statSync } from 'node:fs';
import { join } from 'node:path';
import { claudeLinkPath } from './claudeLink.js';
import type { Env } from './scope.js';
import { STAGE_SKILLS } from './stages.js';

// Whether the agent can call a skill: what Claude Code finds, not what `installed.json` says. A skill linked by hand
// counts, and a link that leads nowhere does not (donut closed-circuit, flavor.md A6).

const hasSkill = (folder: string): boolean =>
  statSync(join(folder, 'SKILL.md'), { throwIfNoEntry: false })?.isFile() === true;

/**
 * The warnings for the stage skills the agent cannot call.
 *
 * @param env The project and the home.
 * @returns One line for each skill missing, in the order of the stages.
 */
export const missingSkills = (env: Env): string[] =>
  STAGE_SKILLS.filter(
    (skill) => !hasSkill(claudeLinkPath('project', skill, env)) && !hasSkill(claudeLinkPath('global', skill, env)),
  ).map((skill) => `warning: the agent cannot call ${skill} (run: fsd install skill ${skill})`);
