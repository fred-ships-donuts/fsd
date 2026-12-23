import { join } from 'node:path';
import {
  approvedLine,
  isUserWords,
  placeApproval,
  VERDICTS,
  verdictLine,
  withoutApproval,
  type ApprovalStage,
  type Verdict,
} from '../core/approval.js';
import { bakeryPaths, donutOrOnly, findDonut } from '../core/bakery.js';
import { cravingProblems, VERDICT } from '../core/cravingCheck.js';
import { PLAN_FILE } from '../core/donutFiles.js';
import { APPROVED, flavorProblems, type FlavorProblem } from '../core/flavorCheck.js';
import { prepProblems } from '../core/prepCheck.js';
import { invalidMessage, notFoundMessage, notInBenchMessage } from '../plan/donut.js';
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
export const NO_VERDICT_FLAGS = 'craving needs --verdict <build|smaller|not now|do not build> and --why "<text>"';
export const BAD_WHY = '--why needs one line of text';
export const CRAVING_ONLY = '--verdict and --why go with craving only';

class ApproveError extends Error {}

const today = (now: Date): string =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

// The file of a stage and the structure check `fsd approve` runs on it, its own approval left out.
function stageFile(
  env: Env,
  stage: ApprovalStage,
  name: string,
  verdict: string | undefined,
): { path: string; check: (text: string) => FlavorProblem[] } {
  const kitchen = join(bakeryPaths(env).root, 'kitchen', name);
  switch (stage) {
    case 'craving': {
      const path = join(kitchen, 'craving.md');
      if (readTextOrNull(path) === null) {
        throw new ApproveError(`no Craving at bakery/kitchen/${name}/craving.md (run: write the Craving first)`);
      }
      return { path, check: (text) => cravingProblems(withoutApproval(text), verdict) };
    }
    case 'prep': {
      const donut = findDonut(env, name);
      if (donut === undefined) {
        throw new ApproveError(notFoundMessage(name));
      }
      if (donut.invalid) {
        throw new ApproveError(invalidMessage(donut));
      }
      if (donut.dir !== 'bench') {
        throw new ApproveError(notInBenchMessage(donut));
      }
      const flavor = readTextOrNull(join(kitchen, 'flavor.md'));
      if (flavor === null) {
        throw new ApproveError(`no Flavor at bakery/kitchen/${name}/flavor.md (run: write the Flavor first)`);
      }
      return { path: join(donut.path, PLAN_FILE), check: (text) => prepProblems(withoutApproval(text), flavor, name) };
    }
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
 * @param typed The donut slug; omitted, the only donut in progress.
 * @param flags `--user`, and `--verdict` with `--why` for the Craving.
 * @param options Where to print, the project and the clock (for tests).
 * @returns 0 with `<stage> approved: sha <12 hex>`, 1 when the words or the structure are refused or on an error.
 */
export function approveCommand(
  stage: ApprovalStage,
  typed: string | undefined,
  flags: ApproveFlags,
  options: ApproveOptions = {},
): number {
  const io = options.io ?? consoleIo;
  try {
    if (!isUserWords(flags.user)) {
      throw new ApproveError(BAD_WORDS);
    }
    const words = flags.user.trim();
    let line = (date: string): string => approvedLine(date, words);
    if (stage === 'craving') {
      if (!VERDICTS.includes(flags.verdict as Verdict) || flags.why === undefined) {
        throw new ApproveError(NO_VERDICT_FLAGS);
      }
      const why = flags.why.trim();
      if (why === '' || /[\r\n]/.test(why)) {
        throw new ApproveError(BAD_WHY);
      }
      line = () => verdictLine(flags.verdict as Verdict, why, words);
    } else if (flags.verdict !== undefined || flags.why !== undefined) {
      throw new ApproveError(CRAVING_ONLY);
    }
    const env = options.env ?? realEnv();
    const picked = donutOrOnly(env, typed);
    if ('error' in picked) {
      throw new ApproveError(picked.error);
    }
    const name = picked.name;
    if (!isSlug(name)) {
      throw new ApproveError(`invalid donut name: ${name}`);
    }
    const { path, check } = stageFile(env, stage, name, flags.verdict);
    const text = readTextOrNull(path) ?? '';
    const problems = check(text);
    if (problems.some((problem) => !problem.warning)) {
      printProblems(io, `${stage}.md`, problems);
      io.err(`${stage} not approved: fix the problems first`);
      return EXIT_FAILED;
    }
    const placed = placeApproval(text, line(today(options.now ?? new Date())));
    const written = placed.text.split(/\r?\n/).find((candidate) => candidate.includes(`sha: ${placed.sha}`)) ?? '';
    if (!(stage === 'craving' ? VERDICT : APPROVED).test(written)) {
      throw new ApproveError(`error: the approval line would be malformed: ${written}`);
    }
    writeTextAtomic(path, placed.text);
    io.out(`${stage} approved: sha ${placed.sha}`);
    return EXIT_OK;
  } catch (error) {
    io.err(
      error instanceof ApproveError
        ? error.message
        : `error: ${error instanceof Error ? error.message : String(error)}`,
    );
    return EXIT_FAILED;
  }
}
