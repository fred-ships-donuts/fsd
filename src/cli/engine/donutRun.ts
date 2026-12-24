import { accessSync, constants } from 'node:fs';
import { exists, nearestExisting } from '../core/fs.js';
import { findDonut, bakeryPaths, openTasks } from '../core/bakery.js';
import type { Env } from '../core/scope.js';
import { changedMessage, bakeryRel, type DonutMovePlan } from '../plan/donut.js';
import { Stop } from './recovery.js';
import { runTransaction, type TransactionOptions, type TransactionOutcome } from './transactionRun.js';

// SPEC 5.5 and 6.9: `donut takeout|archive` as a client of the transaction core. One phase of its own, `apply`: rewrite
// donut.yaml with the new status, create bakery/<to> when missing and move the folder. A failure or a cancel before the
// commit puts everything back; installed.json is neither read nor written.

export type DonutPhase = 'apply';
export type DonutMove = Extract<DonutMovePlan, { kind: 'move' }>;
export type DonutOutcome = TransactionOutcome<DonutPhase, string>;

/** Runs a donut move as a transaction (see the comment at the top). */
export function runDonutMove(
  env: Env,
  move: DonutMove,
  options: TransactionOptions<DonutPhase> = {},
): Promise<DonutOutcome> {
  const dirs = bakeryPaths(env).dirs;
  const metaRel = bakeryRel(move.from, move.slug, 'donut.yaml');
  return runTransaction<DonutPhase, string>(
    {
      scope: 'project',
      env,
      label: move.label,
      firstPhase: 'apply',
      keepAncestors: false,
      verify: () => {
        // The donut must be exactly as it was planned.
        const donut = findDonut(env, move.slug);
        if (!donut || donut.invalid || donut.dir !== move.from || donut.metaText !== move.snapshot) {
          throw new Stop('changed', changedMessage(metaRel));
        }
        if (move.command === 'takeout' && openTasks(donut).length > 0) {
          throw new Stop('changed', changedMessage(metaRel));
        }
        // The destination must be free, and every folder involved writable.
        if (exists(move.destination) !== undefined) {
          throw new Stop(
            'failed',
            `donut ${move.slug} already exists in ${bakeryRel(move.to)} (run: fsd donut list --all)`,
          );
        }
        const toDir = dirs[move.to];
        if (exists(toDir)?.isSymbolicLink()) {
          throw new Stop('failed', `${bakeryRel(move.to)} is a symbolic link`);
        }
        for (const path of [move.donutPath, dirs[move.from], nearestExisting(toDir)]) {
          accessSync(path, constants.W_OK);
        }
      },
      work: async (tx, ctx) => {
        tx.writeTextFiles([...move.also, { path: move.metaPath, content: move.newMetaText, expected: move.snapshot }]);
        await ctx.step();
        tx.ensureDirs(dirs[move.to]);
        await ctx.step();
        try {
          tx.relocate(move.donutPath, move.destination);
        } catch (error) {
          const code = (error as NodeJS.ErrnoException).code;
          if (code === 'EPERM' || code === 'EBUSY') {
            throw new Stop('failed', `donut ${move.slug} is in use by another program, close it and try again`);
          }
          throw error;
        }
        await ctx.step();
      },
      result: () => `moved ${move.slug} to ${bakeryRel(move.to)}`,
    },
    options,
  );
}
