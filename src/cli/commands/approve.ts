import { join } from 'node:path';
import {
  approvedLine,
  placeApproval,
  VERDICTS,
  verdictLine,
  withoutApproval,
  type ApprovalStage,
  type Verdict,
} from '../core/approval.js';
import { donutOrOnly, findDonut, type Donut } from '../core/bakery.js';
import { cravingProblems, VERDICT } from '../core/cravingCheck.js';
import { PLAN_FILE, setDonutStatus } from '../core/donutFiles.js';
import { APPROVED, flavorProblems, type FlavorProblem } from '../core/flavorCheck.js';
import { prepProblems } from '../core/prepCheck.js';
import { riseProblems } from '../core/riseCheck.js';
import { beforeMessage, nextLine, STAGE_NAMES, STAGES } from '../core/stages.js';
import { inFridgeMessage, notInBenchMessage, planDecline, stageRefusal, stageRel } from '../plan/donut.js';
import { runDonutMove } from '../engine/donutRun.js';
import { recoverRuns } from '../engine/recovery.js';
import { readTextOrNull, writeTextAtomic } from '../core/fs.js';
import { realEnv, scopePaths, type Env } from '../core/scope.js';
import { isSlug } from '../core/slug.js';
import { EXIT_FAILED, EXIT_OK } from '../exitCodes.js';
import { printProblems, sourceReader } from './check.js';
import { consoleIo, type Io } from './io.js';

// `fsd approve <stage> [donut]` (bakery/kitchen/expediter/flavor.md): the only writer of the user's approval. It runs
// the structure check of the stage, then writes the approval line with the sha of the file under the header block.

/** The flags of `fsd approve`. */
export interface ApproveFlags {
  verdict?: string;
  why?: string;
}

/** What a test can replace: where lines are printed, the project, the clock and the operations of a move. */
export interface ApproveOptions {
  io?: Io;
  env?: Env;
  now?: Date;
  run?: Parameters<typeof runDonutMove>[2];
}

export const NO_VERDICT_FLAGS = 'craving needs --verdict <bake|smaller|not now|do not build> and --why "<text>"';
export const BAD_VERDICT = '--verdict needs bake, smaller, not now or do not build';
export const BAD_WHY = '--why needs one line of text';
export const CRAVING_ONLY = '--verdict and --why go with craving only';

class ApproveError extends Error {}

const today = (now: Date): string =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

// The file of a stage and the structure check `fsd approve` runs on it, its own approval left out. The donut must be on
// the bench: a document of a donut already handed over is not approved again.
function stageFile(
  env: Env,
  stage: ApprovalStage,
  name: string,
  verdict: string | undefined,
): { donut: Donut; path: string; check: (text: string) => FlavorProblem[] } {
  const donut = findDonut(env, name);
  const refusal = stageRefusal(donut, name);
  if (refusal !== null || donut === undefined) {
    throw new ApproveError(refusal ?? '');
  }
  if (stage === 'craving' && donut.dir === 'fridge') {
    throw new ApproveError(inFridgeMessage(donut.slug));
  }
  if (donut.dir !== 'bench') {
    throw new ApproveError(notInBenchMessage(donut));
  }
  const before = beforeMessage(donut, stage);
  if (before !== null) {
    throw new ApproveError(before);
  }
  const fileOf = (file: string, what: string): string => {
    if (readTextOrNull(join(donut.path, file)) === null) {
      throw new ApproveError(`no ${what} at ${stageRel(donut, file)} (call the skill fsd-${what.toLowerCase()})`);
    }
    return join(donut.path, file);
  };
  switch (stage) {
    case 'craving':
      return {
        donut,
        path: fileOf('craving.md', STAGE_NAMES.craving),
        check: (text) => cravingProblems(withoutApproval(text), verdict),
      };
    case 'prep': {
      const flavor = readTextOrNull(fileOf('flavor.md', STAGE_NAMES.flavor)) ?? '';
      return {
        donut,
        path: fileOf(PLAN_FILE, STAGE_NAMES.prep),
        check: (text) => prepProblems(withoutApproval(text), flavor, name),
      };
    }
    case 'rise': {
      const flavor = readTextOrNull(fileOf('flavor.md', STAGE_NAMES.flavor)) ?? '';
      return {
        donut,
        path: fileOf('rise.md', STAGE_NAMES.rise),
        check: (text) => riseProblems(withoutApproval(text), flavor, name),
      };
    }
    case 'flavor':
      return {
        donut,
        path: fileOf('flavor.md', STAGE_NAMES.flavor),
        check: (text) => flavorProblems(withoutApproval(text), sourceReader(env)),
      };
    default:
      throw new ApproveError(`unknown stage: ${stage}`);
  }
}

/**
 * `fsd approve <stage> <donut>`: writes the user's approval with the sha of the file.
 *
 * @param stage `craving`, `flavor`, `rise` or `prep`.
 * @param typed The donut slug; omitted, the only donut in progress.
 * @param flags `--verdict` with `--why`, for the Craving.
 * @param options Where to print, the project and the clock (for tests).
 * A declined Craving (`not now`, `do not build`) is written, set `declined` and moved to `bakery/fridge/` in one
 * transaction (bakery/kitchen/donut-folder/flavor.md A4).
 *
 * @returns 0 with `<stage> approved: sha <12 hex>`, 1 when the stage before or the structure is refused or on an error.
 */
export async function approveCommand(
  stage: ApprovalStage,
  typed: string | undefined,
  flags: ApproveFlags,
  options: ApproveOptions = {},
): Promise<number> {
  const io = options.io ?? consoleIo;
  try {
    let line = approvedLine;
    if (stage === 'craving') {
      if (flags.verdict === undefined || flags.why === undefined) {
        throw new ApproveError(NO_VERDICT_FLAGS);
      }
      if (!VERDICTS.includes(flags.verdict as Verdict)) {
        throw new ApproveError(BAD_VERDICT);
      }
      const why = flags.why.trim();
      if (why === '' || /[\r\n]/.test(why)) {
        throw new ApproveError(BAD_WHY);
      }
      line = () => verdictLine(flags.verdict as Verdict, why);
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
    const { donut, path, check } = stageFile(env, stage, name, flags.verdict);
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
    if (stage === 'craving' && /^(not now|do not build)$/.test(flags.verdict ?? '')) {
      return await decline(env, donut, { path, content: placed.text, expected: text }, placed.sha, options);
    }
    writeTextAtomic(path, placed.text);
    // Approving the Prep starts the execution (bakery/kitchen/donut-folder/flavor.md A3).
    if (stage === 'prep' && donut.status === 'planning' && donut.metaText !== undefined) {
      writeTextAtomic(donut.metaPath, setDonutStatus(donut.metaText, 'in_progress', options.now ?? new Date()), {
        expected: donut.metaText,
      });
    }
    io.out(`${stage} approved: sha ${placed.sha}`);
    // `smaller` sends the Craving back to be done again: it closes nothing.
    io.out(
      nextLine(
        flags.verdict === 'smaller' ? 'craving' : (STAGES[STAGES.indexOf(stage) + 1] as (typeof STAGES)[number]),
      ),
    );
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

// The declined Craving: the Verdict, `declined` and the move to the fridge as one transaction, so a failure leaves the
// donut as it was.
async function decline(
  env: Env,
  donut: Donut,
  craving: { path: string; content: string; expected: string },
  sha: string,
  options: ApproveOptions,
): Promise<number> {
  const io = options.io ?? consoleIo;
  const now = options.now ?? new Date();
  const warnings: string[] = [];
  try {
    recoverRuns(scopePaths('project', env).cache, warnings);
  } finally {
    for (const warning of warnings) {
      io.err(warning);
    }
  }
  const outcome = await runDonutMove(env, planDecline(env, donut, craving, now), {
    now: () => now,
    ...options.run,
  });
  for (const warning of outcome.warnings) {
    io.err(warning);
  }
  if (outcome.status !== 'done') {
    io.err(outcome.message);
    return EXIT_FAILED;
  }
  io.out(`craving approved: sha ${sha}`);
  io.out(outcome.result);
  return EXIT_OK;
}
