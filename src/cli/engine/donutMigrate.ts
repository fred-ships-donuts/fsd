import { readdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { exists } from '../core/fs.js';
import type { MigratePlan } from '../core/migrate.js';
import type { Env } from '../core/scope.js';
import { Stop } from './recovery.js';
import { runTransaction, type TransactionOptions, type TransactionOutcome } from './transactionRun.js';

// `fsd donut migrate` as a client of the transaction core (bakery/kitchen/donut-folder/flavor.md A8, A14): one donut per
// run, so a donut that fails is undone whole and the others are not touched. One phase of its own, `apply`: create the
// folders, move every file, write `donut.yaml` and the `prep.md` without frontmatter, and remove the emptied Kitchen
// folder.

export type MigratePhase = 'apply';
export type MigrateOutcome = TransactionOutcome<MigratePhase, string>;

/** Moves one donut out of the old layout as a transaction (see the comment at the top). */
export function runDonutMigrate(
  env: Env,
  plan: MigratePlan,
  options: TransactionOptions<MigratePhase> = {},
): Promise<MigrateOutcome> {
  return runTransaction<MigratePhase, string>(
    {
      scope: 'project',
      env,
      label: `migrate ${plan.slug}`,
      firstPhase: 'apply',
      keepAncestors: false,
      verify: () => {
        // The disk must still be as it was planned: every file to move is there, and no destination is taken.
        for (const { from, to } of plan.moves) {
          if (exists(from) === undefined || exists(to) !== undefined) {
            throw new Stop('changed', `${plan.slug} changed while migrating, try again`);
          }
        }
        for (const write of plan.writes.filter((one) => one.expected === null)) {
          if (exists(write.path) !== undefined) {
            throw new Stop('changed', `${plan.slug} changed while migrating, try again`);
          }
        }
      },
      work: async (tx, ctx) => {
        tx.ensureDirs(plan.folder);
        for (const dir of new Set(plan.moves.map((one) => dirname(one.to)))) {
          tx.ensureDirs(dir);
        }
        await ctx.step();
        for (const { from, to } of plan.moves) {
          tx.relocate(from, to);
          await ctx.step();
        }
        tx.writeTextFiles(plan.writes);
        await ctx.step();
        if (plan.kitchen !== undefined) {
          if (readdirSync(plan.kitchen).length > 0) {
            throw new Stop('failed', `bakery/kitchen/${plan.slug} is not empty`);
          }
          tx.displace(plan.kitchen);
          await ctx.step();
        }
      },
      result: () => `migrated ${plan.slug}`,
    },
    options,
  );
}
