#!/usr/bin/env node
import './env.js';
import { Command } from 'commander';
import { normalizeArgs } from './args.js';
import {
  checkCravingCommand,
  checkDoneCommand,
  checkFlavorCommand,
  checkRiseCommand,
  checkStepCommand,
  checkTasteCommand,
  checkTrayCommand,
} from './commands/check.js';
import { initCommand } from './commands/init.js';
import { linkSkillsCommand } from './commands/link.js';
import {
  taskListCommand,
  taskMoveCommand,
  taskNewCommand,
  taskStepAddCommand,
  taskStepStatusCommand,
} from './commands/task.js';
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
    // Root options are read only before the command, so `fsd task new x -f` is not the root `-f`.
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

  const task = program.command('task').description('create, list and move the tasks of nook/ (project scope)');
  task
    .command('new')
    .argument('<title>', 'the task title (after `--` when it starts with -)')
    .option('--json', 'print one JSON object (the format the agent reads)')
    .description('create nook/bench/<slug>/plan.md')
    .action((title: string, options: { json?: boolean }) =>
      done(taskNewCommand(title, { json: options.json === true })),
    );
  task
    .command('list')
    .description('list the tasks of nook/bench and nook/rack')
    .option('--all', 'also list nook/fridge')
    .option('--json', 'print one JSON object (the format the agent reads)')
    .action((options: { all?: boolean; json?: boolean }) =>
      done(taskListCommand({ all: options.all === true, json: options.json === true })),
    );

  task
    .command('done')
    .argument('<task>', 'the task slug')
    .description('move a task of nook/bench with every step closed to nook/rack')
    .action(async (name: string) => done(await taskMoveCommand('done', name)));
  task
    .command('archive')
    .argument('<task>', 'the task slug')
    .description('move a task of nook/rack to nook/fridge')
    .action(async (name: string) => done(await taskMoveCommand('archive', name)));

  const step = task.command('step').description('add steps to a task of nook/bench and change their status');
  step
    .command('add')
    .argument('<task>', 'the task slug')
    .argument('<title>', 'the step title (after `--` when it starts with -)')
    .option('--description <text>', 'what the step is about')
    .option('--json', 'print one JSON object (the format the agent reads)')
    .description('create the next NN-<slug>.yaml, pending')
    .action((name: string, title: string, options: { description?: string; json?: boolean }) =>
      done(
        taskStepAddCommand(name, title, {
          ...(options.description !== undefined ? { description: options.description } : {}),
          json: options.json === true,
        }),
      ),
    );
  for (const [command, status, what] of [
    ['start', 'in_progress', 'mark step <n> as in_progress'],
    ['done', 'done', 'mark step <n> as done'],
    ['skip', 'skipped', 'close step <n> without doing it (skipped)'],
  ] as const) {
    step
      .command(command)
      .argument('<task>', 'the task slug')
      .argument('<n>', 'the step number (1 and 01 are the same)')
      .description(what)
      .action((name: string, n: string) => done(taskStepStatusCommand(name, n, status)));
  }

  const check = program.command('check').description('check a stage of the document chain with a script');
  check
    .command('craving')
    .argument('<task>', 'the task slug (nook/kitchen)')
    .description("check the Craving: the evidence with its source, a measured success, the user's verdict")
    .action((name: string) => done(checkCravingCommand(name)));
  check
    .command('flavor')
    .argument('<task>', 'the task slug (nook/kitchen)')
    .description('check the structure of the Flavor before it is presented')
    .action((name: string) => done(checkFlavorCommand(name)));
  check
    .command('rise')
    .argument('<task>', 'the task slug (nook/kitchen)')
    .description('check the Rise against its approved Flavor: a mechanism per Must never, the Landing, the cold read')
    .action((name: string) => done(checkRiseCommand(name)));
  check
    .command('tray')
    .argument('<task>', 'the task slug (nook/bench)')
    .description('check the Tray against its approved Flavor before it is presented')
    .action((name: string) => done(checkTrayCommand(name)));
  check
    .command('done')
    .argument('<task>', 'the task slug (nook/bench)')
    .description('the closing gate: approvals, proofs at the last code commit, a clean tree, every finding closed')
    .action((name: string) => done(checkDoneCommand(name)));
  check
    .command('taste')
    .argument('<task>', 'the task slug (nook/bench)')
    .description('(Unix only) run the proofs of plan.md against the acceptance items of the Flavor and write proofs.md')
    .action((name: string) => done(checkTasteCommand(name)));
  check
    .command('step')
    .description('(Unix only) refuse a commit that deletes, skips or weakens a test, against HEAD')
    .option('--staged', 'check only the staged changes (for a pre-commit hook)')
    .option('--message <text>', 'the commit message (read for "Test deleted: <path> - <why>")')
    .option('--message-file <path>', 'the commit message file (as git passes it to a commit-msg hook)')
    .action((options: { staged?: boolean; message?: string; messageFile?: string }) =>
      done(
        checkStepCommand({
          staged: options.staged === true,
          ...(options.message !== undefined ? { message: options.message } : {}),
          ...(options.messageFile !== undefined ? { messageFile: options.messageFile } : {}),
        }),
      ),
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
