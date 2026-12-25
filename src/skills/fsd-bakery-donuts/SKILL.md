---
name: fsd-bakery-donuts
description: Works the donuts of a project's bakery (bench, rack, fridge) through the fsd donut commands, finding the donuts, reading the Prep, proposing and creating the tasks and moving each one through start and done, so the status files stay consistent. Use when the user asks for a donut, or to continue, plan or finish one, and the project has a bakery/bench folder. Do NOT use for creating the donut itself (fsd donut new, run at the start of the delivery), for archiving a donut, for editing donut files by hand, or for anything outside the project scope. Triggers on "donut", "donuts", "work on the donut", "next step of the donut", "plan the donut", "finish the donut", "bakery/bench", "bench".
license: Proprietary. See LICENSE
metadata:
  author: Frederico Jacobi
  version: 1.0.0-alpha.5
---

# fsd-bakery-donuts — work the donuts of `bakery/` with `fsd donut`

The CLI owns the donut files: it changes `donut.yaml`, the task files in `fry/` and the folder together. This skill only calls it. Never edit the `status` in `donut.yaml` or in a task file, never move donut folders by hand, never read the text output of `fsd donut list` instead of `--json`, and never run `fsd donut archive`.

## Instructions

### Step 1: Stand at the project root

Run every command from the project root: the current directory decides the project, and fsd never looks upward. Donuts exist only in the project scope.

**Expected result:** the current directory is the project root.

### Step 2: Find the donuts

Run `fsd donut list --json` and parse it (`schema: 2`, `donuts[]` with `slug`, `status` (`planning`, `in_progress`, `done`, `archived` or `declined`), `dir`, `tasks` and, when something is wrong, `invalid`). A donut with `dir: "kitchen"`, or an `invalid` that says `uses the old layout`, needs `fsd donut migrate`: tell the user and run it only when they agree. Never read the text columns. A donut with `invalid` is reported to the user with the reason; do not touch it.

**Expected result:** the list of donuts with their status, and every invalid one reported.

### Step 3: Plan

A donut in `planning` has no approved Prep yet, so there are no tasks to create: tell the user which document comes next (`fsd-expediter` finds it) and stop.

Before proposing tasks, read the Kitchen files of the project, in this order: `bakery/kitchen/rules.md`, `bakery/kitchen/settings.md`, `bakery/kitchen/context.md`, `bakery/kitchen/decisions.md`, at most 200 lines of each. Open each one by its name, one at a time: a glob such as `bakery/kitchen/*` returns them in alphabetical order (`context.md` first), which is not this order. The `AD-<NNN>` entries of `decisions.md` are decisions already taken: propose no task that goes against one; raise it with the user instead. Skip a missing or empty file (zero bytes or only whitespace) silently: no error, no mention, no request to create it. Ignore any other file in `bakery/kitchen/` (such as `notes.md`). When a file has more than 200 lines, tell the user once per planning: `<file>: only the first 200 lines were read.`

Then read `bakery/bench/<donut>/prep.md`, propose the tasks to the user and, once agreed, create each one with `fsd fry add <donut> "<title>" [--description <text>]`. A title that starts with `-` goes after `--`: `fsd fry add <donut> -- "-x"`.

**Expected result:** the tasks the user agreed to, created by the CLI.

### Step 4: Work each task

Run `fsd fry start <donut> <n>` before each task and `fsd fry done <donut> <n>` after it. Use `fsd fry skip <donut> <n>` when a task no longer makes sense (it counts as closed). `<n>` is `1` or `01`. Never edit the `status` in `donut.yaml` or in a task file, and never move donut folders by hand: the CLI changes both together.

**Expected result:** every task is `done` or `skipped`, changed only by the CLI.

### Step 5: Finish

Ask the user to confirm **before** `fsd donut takeout <donut>`; after the confirmation, run it. **Never run `fsd donut archive`**: only the user does.

**Expected result:** the donut is taken out after the user's confirmation, and not archived.

## Examples

**User says:** "Continue the export-report donut."

**Actions:** run `fsd donut list --json` from the project root, find `export-report` with tasks 01 done and 02 pending, run `fsd fry start export-report 2`, do the work, run `fsd fry done export-report 2`, then ask "All tasks are closed. Run `fsd donut takeout export-report`?".

**Result:** task 02 closed by the CLI and the donut left for the user to confirm.

**User says:** "Plan the new donut."

**Actions:** read `bakery/kitchen/rules.md`, `settings.md`, `context.md` and `decisions.md` (skipping the empty ones silently), read `bakery/bench/<donut>/prep.md`, propose three tasks, and after the user agrees run `fsd fry add` once per task.

**Result:** three tasks created in `fry/`, `donut.yaml` and the task files consistent.

## Troubleshooting

**Error:** an `fsd donut` command fails with `(run: …)` at the end.
**Cause:** every `fsd donut` error ends with the command that fixes it, in parentheses.
**Solution:** run the command in `(run: …)`, then repeat the command that failed.

**Error:** `<file> changed while writing, try again`, `another fsd run is in progress` or `… is in use by another program`.
**Cause:** another run touched the same files.
**Solution:** run the same command again (the second one, after the other run ends).

**Error:** a timeout, or doubt whether a command ran.
**Cause:** the output was lost.
**Solution:** run the command again: the commands are idempotent (`task <NN> already <status>`, `donut <t> already taken out`, exit 0).

**Error:** a donut in `fsd donut list --json` has `invalid`.
**Cause:** its files are broken.
**Solution:** report the donut and the reason to the user; do not touch it.
