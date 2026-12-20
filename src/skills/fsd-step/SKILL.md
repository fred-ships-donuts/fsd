---
name: fsd-step
description: Writes and builds one Step (TASK) of an fsd delivery, owned by the Dev, creating it with fsd task step add from one Tray item in at most 30 lines, building it with its tests and committing it after fsd check step passes. Use when the Tray exists and the user asks to write a step, break the plan into steps or build the next step. Do NOT use for the Tray (fsd-tray), the Taste (fsd-taste) or other stages, for running steps and task done (fsd-nook-tasks), for editing a previous document, or for moving task folders by hand. Triggers on "step", "TASK", "write the step", "break the plan into steps".
license: Proprietary. See LICENSE
metadata:
  author: Frederico Jacobi
  version: 1.0.0-alpha.2
---

# fsd-step — Step (TASK)

Writes the fifth document of a delivery, one per Tray item. Stage: **Step** (TASK). Owner: Dev. Question it answers: what is one executable, verifiable step? Running the steps and `task done` stay with `fsd-nook-tasks`; this skill writes the step content and builds it.

## Instructions

### Step 1: Read only the input

Read ONLY one Tray item, `tray.md#<n>-<title-slug>` (in `plan.md`). Never the whole previous document and never `SPEC.md`.

**Expected result:** you know one delivery item of the Tray, and nothing else was read.

### Step 2: Look at the example

Look at `templates/step.example.md` to see the expected size and tone.

**Expected result:** you know the shape of `Source`, `Do` and `Done when`.

### Step 3: Create the step with the CLI

Create the step ONLY with `fsd task step add <task> "<title>" --description "<text>"`. The text carries `Source`, `Do` and `Done when`, as in `templates/step.example.md`. Write `Source: <path>#<anchor> — <one line>` exactly as in `templates/step.md`, here `tray.md#<n>-<title-slug>`; a generic link such as "see SPEC" is not allowed: always a path plus an anchor. Never write the yaml by hand and never edit `status` (use `start`, `done` or `skip`). Keep to the size limit: 30 lines, counted without the header block.

**Expected result:** the step exists in the task, created by the CLI, under 30 lines.

### Step 4: Build the step with its tests

Build the step with its tests, following `fsd-coding` (ask before you assume, the least code, only what the Step names, a goal you can check). A test that proves a Flavor item is named after it (`A1 …`), as the Tray's `## Proofs` expects.

**Expected result:** the step's `Done when` runs and passes.

### Step 5: Commit after fsd check step

One commit per Step. Before `git commit`, run `fsd check step --message "<the message>"` from the project root. Fix every refusal in the code: never delete, skip or weaken a test to pass it. A test that leaves with its requirement is named in the message: `Test deleted: <path> - <why>`.

**Expected result:** `fsd check step` printed `step check: ok`, then one commit.

### Step 6: Check before finishing

- The line count is under 30.
- `fsd check step` printed `step check: ok` for the commit.
- The anchor in `Source` exists as a heading in the target file (`grep -n '^#' <file>`).
- Only this stage was written: no other stage of the chain, no edit to a previous document, no folder moved by hand.

**Expected result:** the four checks hold; otherwise go back to the step that failed.

## Examples

**User says:** "Write and build the first step of export-report."

**Actions:** read only `tray.md#1-add-the-export-command`, look at `templates/step.example.md`, run `fsd task step add export-report "Add the export command" --description "Source: tray.md#1-add-the-export-command — register the command and read the report lines …"`, write the test and the code, run `fsd check step --message "feat(report): add the export command"`, then commit.

**Result:** one step created by the CLI, one commit, and `step check: ok` in the output.

## Troubleshooting

**Error:** `fsd check step` refuses the commit.
**Cause:** a test fails, or a test was deleted, skipped or weakened.
**Solution:** fix the code; never weaken the test. A test that leaves with its requirement goes in the message as `Test deleted: <path> - <why>`.

**Error:** the step title starts with `-` and `fsd task step add` reads it as an option.
**Cause:** the CLI parses it as a flag.
**Solution:** put the title after `--`: `fsd task step add <task> -- "-x"`.

**Error:** the Tray item is too big for 30 lines or one commit.
**Cause:** the Tray item holds more than one step.
**Solution:** tell the user the Tray item holds more than one step and let them decide; never edit the Tray (that is `fsd-tray`).
