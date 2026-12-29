#!/usr/bin/env node
import './env.js';
import { Command } from 'commander';
import { normalizeArgs } from './args.js';
import {
  checkCravingCommand,
  checkTakeoutCommand,
  checkFlavorCommand,
  checkRiseCommand,
  checkFryCommand,
  checkTasteCommand,
  checkPrepCommand,
} from './commands/check.js';
import { approveCommand } from './commands/approve.js';
import type { ApprovalStage } from './core/approval.js';
import { initCommand } from './commands/init.js';
import { linkSkillsCommand } from './commands/link.js';
import { installSkillsCommand, listSkillsCommand, removeSkillsCommand } from './commands/skills.js';
import {
  donutDiscardCommand,
  donutListCommand,
  donutMigrateCommand,
  donutMoveCommand,
  donutNewCommand,
  fryAddCommand,
  fryStatusCommand,
} from './commands/donut.js';
import { updateCliCommand, updateSkillsCommand } from './commands/update.js';
import { version } from './core/package.js';

// The `fsd` binary: translates the shortcuts, wires each command to commander and sets the exit code. No rules here.

type ForceOption = { force?: boolean };

function buildProgram(done: (code: number) => void): Command {
  const program = new Command('fsd')
    .description('Install, update and remove the Fred Ships Donuts skills')
    .version(version, '-v, --version', 'print the version')
    .helpOption('-h, --help', 'show help')
    .option('-u', 'shortcut for `update`')
    .option('-s', 'shortcut for `skill` (with update or link)')
    .option('-f', 'shortcut for `--force` (with update skill or link skill)')
    .showHelpAfterError('(run `fsd --help` for usage)')
    // Root options are read only before the command, so `fsd donut new x -f` is not the root `-f`.
    .enablePositionalOptions();

  program
    .command('init')
    .description('open the interactive wizard')
    .action(async () => done(await initCommand(version)));

  const update = program
    .command('update')
    .description('update the fsd CLI')
    .action(async () => done(await updateCliCommand(version)));
  update
    .command('skill [name]')
    .description('update the installed skills (all, or only <name>)')
    .option('-f, --force', 'replace a skill of the same name that is in the way')
    .action(async (name: string | undefined, options: ForceOption) =>
      done(await updateSkillsCommand(name, { force: options.force === true })),
    );

  const link = program.command('link').description('link installed skills that have no link');
  link
    .command('skill [name]')
    .description('link the installed skills that have no link (all, or only <name>)')
    .option('-f, --force', 'replace a skill of the same name that is in the way')
    .action(async (name: string | undefined, options: ForceOption) =>
      done(await linkSkillsCommand(name, { force: options.force === true })),
    );

  type ScopeFlags = { global?: boolean; force?: boolean };
  program
    .command('install')
    .description('install skills without the wizard')
    .command('skill [names...]')
    .description(
      'install or upgrade skills of the catalog (all, or only <names>) in the project, or with --global in ~',
    )
    .option('--global', 'the global scope (~) instead of the project')
    .option('-f, --force', 'replace a skill of the same name that is in the way')
    .action(async (names: string[], options: ScopeFlags) =>
      done(await installSkillsCommand(names, { global: options.global === true, force: options.force === true })),
    );
  program
    .command('remove')
    .description('remove skills without the wizard')
    .command('skill <names...>')
    .description('remove installed skills from the project, or with --global from ~')
    .option('--global', 'the global scope (~) instead of the project')
    .action(async (names: string[], options: ScopeFlags) =>
      done(await removeSkillsCommand(names, { global: options.global === true })),
    );
  program
    .command('list')
    .description('list skills without the wizard')
    .command('skill')
    .description('list the skills of the catalog with their state in the global and the project scope')
    .option('--json', 'print one JSON object (the format the agent reads)')
    .action((options: { json?: boolean }) => done(listSkillsCommand({ json: options.json === true })));

  const donut = program.command('donut').description('create, list and move the donuts of bakery/ (project scope)');
  donut
    .command('new')
    .argument('<title>', 'the donut title (after `--` when it starts with -)')
    .option('--json', 'print one JSON object (the format the agent reads)')
    .description('create bakery/bench/<donut>/donut.yaml, the first step of a delivery')
    .action((title: string, options: { json?: boolean }) =>
      done(donutNewCommand(title, { json: options.json === true })),
    );
  donut
    .command('list')
    .description('list the donuts of bakery/bench and bakery/rack')
    .option('--all', 'also list bakery/fridge')
    .option('--json', 'print one JSON object (the format the agent reads)')
    .action((options: { all?: boolean; json?: boolean }) =>
      done(donutListCommand({ all: options.all === true, json: options.json === true })),
    );

  donut
    .command('takeout')
    .argument('<donut>', 'the donut slug')
    .option('--yes', 'end the donut; without it, only check and say what would be moved')
    .description('run fsd check takeout, then move a donut of bakery/bench with every task closed to bakery/rack')
    .action(async (name: string, options: { yes?: boolean }) =>
      done(await donutMoveCommand('takeout', name, { yes: options.yes === true })),
    );
  donut
    .command('archive')
    .argument('<donut>', 'the donut slug')
    .description('move a donut of bakery/rack to bakery/fridge')
    .action(async (name: string) => done(await donutMoveCommand('archive', name)));
  donut
    .command('discard')
    .argument('<donut>', 'the donut slug')
    .option('--yes', 'remove it; without it, only say what would be removed')
    .description('remove a donut of bakery/bench, whole')
    .action((name: string, options: { yes?: boolean }) => done(donutDiscardCommand(name, options.yes === true)));
  donut
    .command('migrate')
    .description('move every donut of the old layout to one folder per donut (bakery/<dir>/<donut>/)')
    .action(async () => done(await donutMigrateCommand()));

  const fry = program.command('fry').description('add the tasks of a donut of bakery/bench and change their status');
  fry
    .command('add')
    .argument('<donut>', 'the donut slug')
    .argument('<title>', 'the task title (after `--` when it starts with -)')
    .option('--description <text>', 'what the task is about')
    .option('--json', 'print one JSON object (the format the agent reads)')
    .description('create the next fry-NN-<slug>.yaml, pending')
    .action((name: string, title: string, options: { description?: string; json?: boolean }) =>
      done(
        fryAddCommand(name, title, {
          ...(options.description !== undefined ? { description: options.description } : {}),
          json: options.json === true,
        }),
      ),
    );
  for (const [command, status, what] of [
    ['start', 'in_progress', 'mark task <n> as in_progress'],
    ['done', 'done', 'mark task <n> as done'],
    ['skip', 'skipped', 'close task <n> without doing it (skipped)'],
  ] as const) {
    fry
      .command(command)
      .argument('<donut>', 'the donut slug')
      .argument('<n>', 'the task number (1 and 01 are the same)')
      .description(what)
      .action((name: string, n: string) => done(fryStatusCommand(name, n, status)));
  }

  program
    .command('approve')
    .argument('<stage>', 'craving, flavor, rise or prep')
    .argument('[donut]', 'the donut slug; omitted, the only donut in progress')
    .description("write the user's approval with the sha of the file, after the stage's structure check")
    .option('--verdict <verdict>', 'craving only: bake, smaller, not now or do not build')
    .option('--why <text>', 'craving only: why, in one line')
    .action(async (stage: string, name: string | undefined, options: { verdict?: string; why?: string }) =>
      done(await approveCommand(stage as ApprovalStage, name, options)),
    );

  const check = program.command('check').description('check a stage of the document chain with a script');
  check
    .command('craving')
    .argument('[donut]', 'the donut slug (omitted, the only donut in progress)')
    .description("check the Craving: the evidence with its source, a measured success, the user's verdict")
    .option('--approved', "also require the user's verdict, with a sha equal to the file now")
    .action((name: string | undefined, options: { approved?: boolean }) =>
      done(checkCravingCommand(name, { approved: options.approved === true })),
    );
  check
    .command('flavor')
    .argument('[donut]', 'the donut slug (omitted, the only donut in progress)')
    .description('check the structure of the Flavor before it is presented')
    .option('--approved', "also require the user's approval, with a sha equal to the file now")
    .action((name: string | undefined, options: { approved?: boolean }) =>
      done(checkFlavorCommand(name, { approved: options.approved === true })),
    );
  check
    .command('rise')
    .argument('[donut]', 'the donut slug (omitted, the only donut in progress)')
    .description('check the Rise against its approved Flavor: a mechanism per Must never, the Landing, the cold read')
    .option('--approved', "also require the user's approval, with a sha equal to the file now")
    .action((name: string | undefined, options: { approved?: boolean }) =>
      done(checkRiseCommand(name, { approved: options.approved === true })),
    );
  check
    .command('prep')
    .argument('[donut]', 'the donut slug (bakery/bench; omitted, the only donut in progress)')
    .description('check the Prep against its approved Flavor before it is presented')
    .option('--approved', "also require the user's approval, with a sha equal to the file now")
    .action((name: string | undefined, options: { approved?: boolean }) =>
      done(checkPrepCommand(name, { approved: options.approved === true })),
    );
  check
    .command('takeout')
    .argument('[donut]', 'the donut slug (bakery/bench; omitted, the only donut in progress)')
    .description('the closing gate: approvals, proofs of the code as it is now, no test weakened, every finding closed')
    .action((name?: string) => done(checkTakeoutCommand(name)));
  check
    .command('taste')
    .argument('[donut]', 'the donut slug (bakery/bench; omitted, the only donut in progress)')
    .description('(Unix only) run the proofs of prep.md against the acceptance items of the Flavor and write proofs.md')
    .action((name?: string) => done(checkTasteCommand(name)));
  check
    .command('fry')
    .argument('[donut]', 'the donut slug (bakery/bench; omitted, the only donut in progress)')
    .description('(Unix only) refuse a test deleted, skipped or weakened since the last check that passed')
    .option(
      '--test-deleted <text>',
      'a test file that left with its requirement: "<path> - <why>" (repeatable)',
      (text: string, all: string[]) => [...all, text],
      [] as string[],
    )
    .action((name: string | undefined, options: { testDeleted: string[] }) =>
      done(checkFryCommand(name, { testDeleted: options.testDeleted })),
    );

  return program;
}

async function main(): Promise<void> {
  const normalized = normalizeArgs(process.argv.slice(2));
  if ('error' in normalized) {
    console.error(`error: ${normalized.error}\n(run \`fsd --help\` for usage)`);
    process.exit(1);
  }

  let code = 0;
  const program = buildProgram((value) => (code = value));
  if (normalized.args.length === 0) {
    program.outputHelp();
    return;
  }
  await program.parseAsync(normalized.args, { from: 'user' });
  process.exitCode = code;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
