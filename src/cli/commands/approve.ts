import { join } from 'node:path';
import { approvedLine, isUserWords, placeApproval, withoutApproval, type ApprovalStage } from '../core/approval.js';
import { bakeryPaths } from '../core/bakery.js';
import { flavorProblems, type FlavorProblem } from '../core/flavorCheck.js';
import { readTextOrNull, writeTextAtomic } from '../core/fs.js';
import { realEnv, type Env } from '../core/scope.js';
import { isSlug } from '../core/slug.js';
import { EXIT_FAILED, EXIT_OK } from '../exitCodes.js';
import { printProblems, sourceReader } from './check.js';
import { consoleIo, type Io } from './io.js';

// `fsd approve <stage> [donut]` (bakery/kitchen/expediter/flavor.md): the only writer of the user's approval. It runs
// the structure check of the stage, then writes the approval line with the sha of the file under the header block.

/** The flags of `fsd approve`. */
export interface ApproveFlags {
  user?: string;
  verdict?: string;
  why?: string;
}

/** What a test can replace: where lines are printed, the project and the clock. */
export interface ApproveOptions {
  io?: Io;
  env?: Env;
  now?: Date;
}

export const BAD_WORDS = "--user needs the user's words: one line, 3 characters or more, with no quotes";

class ApproveError extends Error {}

const today = (now: Date): string =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

// The file of a stage and the structure check `fsd approve` runs on it, its own approval left out.
function stageFile(env: Env, stage: ApprovalStage, name: string): { path: string; check: (text: string) => FlavorProblem[] } {
  const kitchen = join(bakeryPaths(env).root, 'kitchen', name);
  switch (stage) {
    case 'flavor': {
      const path = join(kitchen, 'flavor.md');
      if (readTextOrNull(path) === null) {
        throw new ApproveError(`no Flavor at bakery/kitchen/${name}/flavor.md (run: write the Flavor first)`);
      }
      return { path, check: (text) => flavorProblems(withoutApproval(text), sourceReader(env)) };
    }
    default:
      throw new ApproveError(`unknown stage: ${stage}`);
  }
}

/**
 * `fsd approve <stage> <donut> --user "<words>"`: writes the user's approval with the sha of the file.
 *
 * @param stage `craving`, `flavor` or `prep`.
 * @param name The donut slug.
 * @param flags `--user`, and `--verdict` with `--why` for the Craving.
 * @param options Where to print, the project and the clock (for tests).
 * @returns 0 with `<stage> approved: sha <12 hex>`, 1 when the words or the structure are refused or on an error.
 */
export function approveCommand(
  stage: ApprovalStage,
  name: string,
  flags: ApproveFlags,
  options: ApproveOptions = {},
): number {
  const io = options.io ?? consoleIo;
  try {
    if (!isUserWords(flags.user)) {
      throw new ApproveError(BAD_WORDS);
    }
    if (!isSlug(name)) {
      throw new ApproveError(`invalid donut name: ${name}`);
    }
    const env = options.env ?? realEnv();
    const { path, check } = stageFile(env, stage, name);
    const text = readTextOrNull(path) ?? '';
    const problems = check(text);
    if (problems.some((problem) => !problem.warning)) {
      printProblems(io, `${stage}.md`, problems);
      io.err(`${stage} not approved: fix the problems first`);
      return EXIT_FAILED;
    }
    const placed = placeApproval(text, approvedLine(today(options.now ?? new Date()), flags.user.trim()));
    writeTextAtomic(path, placed.text);
    io.out(`${stage} approved: sha ${placed.sha}`);
    return EXIT_OK;
  } catch (error) {
    io.err(error instanceof ApproveError ? error.message : `error: ${error instanceof Error ? error.message : String(error)}`);
    return EXIT_FAILED;
  }
}
