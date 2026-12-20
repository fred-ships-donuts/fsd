---
name: fsd-nook-tasks
description: Works the tasks of a project's nook (bench, rack, fridge) through the fsd task commands, finding the tasks, reading plan.md, proposing and creating the steps and moving each one through start and done, so the status files stay consistent. Use when the user asks for a task, or to continue, plan or finish one, and the project has a nook/bench folder. Do NOT use for creating the task itself (fsd task new, run by the user), for archiving a task, for editing task files by hand, or for anything outside the project scope. Triggers on "task", "tasks", "work on the task", "next step of the task", "plan the task", "finish the task", "nook/bench", "bench".
license: Proprietary. See LICENSE
metadata:
  author: Frederico Jacobi
  version: 1.0.0-alpha.3
---

# fsd-nook-tasks — work the tasks of `nook/` with `fsd task`

The CLI owns the task files: it changes `plan.md`, the step files and the folder together. This skill only calls it. Never edit the `status` in `plan.md` or in a step file, never move task folders by hand, never read the text output of `fsd task list` instead of `--json`, and never run `fsd task archive`.

## Instructions

### Step 1: Stand at the project root

Run every command from the project root: the current directory decides the project, and fsd never looks upward. Tasks exist only in the project scope.

**Expected result:** the current directory is the project root.

### Step 2: Find the tasks

Run `fsd task list --json` and parse it (`schema: 1`, `tasks[]` with `slug`, `status`, `dir`, `steps` and, when something is wrong, `invalid`). Never read the text columns. A task with `invalid` is reported to the user with the reason; do not touch it.

**Expected result:** the list of tasks with their status, and every invalid one reported.

### Step 3: Plan

Before proposing steps, read the Kitchen files of the project, in this order: `nook/kitchen/rules.md`, `nook/kitchen/settings.md`, `nook/kitchen/context.md`, at most 200 lines of each. Skip a missing or empty file (zero bytes or only whitespace) silently: no error, no mention, no request to create it. Ignore any other file in `nook/kitchen/` (such as `notes.md`). When a file has more than 200 lines, tell the user once per planning: `<file>: only the first 200 lines were read.`

Then read `nook/bench/<slug>/plan.md`, propose the steps to the user and, once agreed, create each one with `fsd task step add <task> "<title>" [--description <text>]`. A title that starts with `-` goes after `--`: `fsd task step add <task> -- "-x"`.

**Expected result:** the steps the user agreed to, created by the CLI.

### Step 4: Work each step

Run `fsd task step start <task> <n>` before each step and `fsd task step done <task> <n>` after it. Use `fsd task step skip <task> <n>` when a step no longer makes sense (it counts as closed). `<n>` is `1` or `01`. Never edit the `status` in `plan.md` or in a step file, and never move task folders by hand: the CLI changes both together.

**Expected result:** every step is `done` or `skipped`, changed only by the CLI.

### Step 5: Finish

Ask the user to confirm **before** `fsd task done <task>`; after the confirmation, run it. **Never run `fsd task archive`**: only the user does.

**Expected result:** the task is done after the user's confirmation, and not archived.

## Examples

**User says:** "Continue the export-report task."

**Actions:** run `fsd task list --json` from the project root, find `export-report` with steps 01 done and 02 pending, run `fsd task step start export-report 2`, do the work, run `fsd task step done export-report 2`, then ask "All steps are closed. Run `fsd task done export-report`?".

**Result:** step 02 closed by the CLI and the task left for the user to confirm.

**User says:** "Plan the new task."

**Actions:** read `nook/kitchen/rules.md`, `settings.md` and `context.md` (skipping the empty ones silently), read `nook/bench/<slug>/plan.md`, propose three steps, and after the user agrees run `fsd task step add` once per step.

**Result:** three steps created, `plan.md` and the step files consistent.

## Troubleshooting

**Error:** an `fsd task` command fails with `(run: …)` at the end.
**Cause:** every `fsd task` error ends with the command that fixes it, in parentheses.
**Solution:** run the command in `(run: …)`, then repeat the command that failed.

**Error:** `<file> changed while writing, try again`, `another fsd run is in progress` or `… is in use by another program`.
**Cause:** another run touched the same files.
**Solution:** run the same command again (the second one, after the other run ends).

**Error:** a timeout, or doubt whether a command ran.
**Cause:** the output was lost.
**Solution:** run the command again: the commands are idempotent (`step <NN> already <status>`, `task <t> already done`, exit 0).

**Error:** a task in `fsd task list --json` has `invalid`.
**Cause:** its files are broken.
**Solution:** report the task and the reason to the user; do not touch it.
