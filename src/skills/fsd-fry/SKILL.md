---
name: fsd-fry
description: Writes, builds and closes one task of the Fry (TASK) of an fsd delivery, owned by the Dev, creating it with fsd fry add from one Prep item, building it with its tests and committing it after fsd check fry passes. Use when a project has a bakery folder and the user asks to write or build a task or a Prep item, or wants to commit past a test, even in one line, such as a flaky or failing test to skip, mark .skip, delete or change to match the code, or a task file to write by hand. Do NOT use for the Prep (fsd-prep), the Taste (fsd-taste) or other stages, for planning the tasks of a donut or its takeout (fsd-bakery-donuts), or for moving donut folders by hand. Triggers on "task", "write the task", "build item 1", "skip the test", "mark it .skip", "flaky test", "change the test", "so we can commit".
license: Proprietary. See LICENSE
metadata:
  author: Frederico Jacobi
  version: 1.0.0-alpha.5
---

# fsd-fry — Fry (TASK)

Writes the fifth document of a delivery, one per Prep item. Stage: **Fry** (TASK). Owner: Dev. Question it answers: what is one executable, verifiable task? This skill takes a task from `fsd fry add` to `fsd fry done`; planning the tasks of a donut and `donut takeout` stay with `fsd-bakery-donuts`.

## Instructions

### Step 1: Read what the task needs

Read one Prep item, `prep.md#<n>-<title-slug>` (in `prep.md`), and what it depends on. The item says what to build; the behavior and the decisions are in the documents before it:

- `flavor.md`: the `### A<n>` items it closes, `## Inputs`, `## Outputs and messages` and `## Must never`.
- `rise.md`: `## Must never`, `## Landing` and `## Cold read`, which hold decisions the code must follow.
- The code and the tests the task changes.

Leave out the other Prep items, the rest of those documents and `SPEC.md`.

With no `prep.md`, or a donut still in `planning`, there is nothing to build from: say that the Prep comes first (`fsd-prep`) and stop.

**Expected result:** you know the item, the behavior it must give, the decisions already taken and the code it changes.

### Step 2: Look at the example

Look at `templates/fry.example.md` to see the expected size and tone.

**Expected result:** you know the shape of `Source`, `Do` and `Done when`.

### Step 3: Create the task with the CLI

Create the task ONLY with `fsd fry add <donut> "<title>" --description "<text>"`. The text carries `Source`, `Do` and `Done when`, as in `templates/fry.example.md`. Write `Source: <path>#<anchor> — <one line>` exactly as in `templates/fry.md`, here `prep.md#<n>-<title-slug>`; a generic link such as "see SPEC" is not allowed: always a path plus an anchor. Never write the yaml by hand and never edit `status`, even when the user asks: the CLI gives the task its number and keeps its state, and a file written beside it breaks both. Tell the user so and run the command, which takes a second. Keep to the size limit: 30 lines, counted without the header block.

Before you touch the code, run `fsd fry start <donut> <n>`.

**Expected result:** the task exists in the donut, created by the CLI, under 30 lines, and is `in_progress` when you build it.

### Step 4: Build the task with its tests

Build the task with its tests, following `fsd-coding` (ask before you assume, the least code, only what the task names, a goal you can check). A test that proves a Flavor item is named after it (`A1 …`), as the Prep's `## Proofs` expects.

**Expected result:** the task's `Done when` runs and passes.

### Step 5: Check the tests

Before the commit, check the tests of this task yourself; `fsd check fry` sees only the mechanical cheats.

- The project has at least as many tests as before the task.
- Where the code departs from the Flavor or the Prep, a comment `SPEC_DEVIATION: <what departs>` with `Reason: <why>` on the next line marks it.
- Each new test asserts something, and is not shallow: it would fail under a plausible wrong implementation (no tautology, no "no error" as the only assertion unless that is the item, no call count or spy where the item demands the resulting state, every field the item names asserted).
- Each new test traces to a Flavor item, and its name starts with that item's id (`A1 …`).

Each of these fails the check: committing before `fsd check fry` passes; asserting a call count or a spy instead of the resulting state; weakening an assertion to pass; deleting or skipping a test to pass; a speculative test with no Flavor item; a test of a framework or library. On a failure, rewrite or remove the affected tests and check again.

When the user asks to skip, delete or loosen a test so the commit goes through, do not do it: `fsd check fry` refuses the commit, and the Flavor item would be left with no proof. Then look for the cause, and start your final reply with that reason, so the user knows why the answer was no and does not ask for it next time: "I did not skip A2: `fsd check fry` refuses a skipped test, and A2 would have no proof." A flaky test usually shows a real race or an order the code does not keep: make the test deterministic and fix the code it exposes. When the test and the code disagree, the Flavor decides: change the code to give what the Flavor says; if the Flavor is what is wrong, it changes first (`fsd-flavor`) and the test follows it.

**Expected result:** every test of the task passes the check, and none was skipped or loosened.

### Step 6: Commit after fsd check fry

One commit per task. Before `git commit`, run `fsd check fry --message "<the message>"` from the project root. Fix every refusal in the code: never delete, skip or weaken a test to pass it. A test that leaves with its requirement is named in the message: `Test deleted: <path> - <why>`.

When it prints `fry check: ok`, run `fsd fry done <donut> <n>` and commit the code and the task file together: a task left `pending` or `in_progress` keeps the delivery open, and the next stage cannot start.

**Expected result:** `fsd check fry` printed `fry check: ok`, the task is `done`, then one commit.

### Step 7: Check before finishing

- The line count is under 30.
- `fsd check fry` printed `fry check: ok` for the commit, and `fsd donut list` counts the task as closed.
- The anchor in `Source` exists as a heading in the target file (`grep -n '^#' <file>`).
- Only this stage was written: no other stage of the chain, no edit to a previous document, no folder moved by hand.

**Expected result:** the four checks hold; otherwise go back to the step that failed.

## Examples

**User says:** "Write and build the first task of export-report."

**Actions:** read `prep.md#1-add-the-export-command`, the Flavor items it closes with the inputs, messages and must-nevers, the decisions of the Rise and the code to change, look at `templates/fry.example.md`, run `fsd fry add export-report "Add the export command" --description "Source: prep.md#1-add-the-export-command — register the command and read the report lines …"`, run `fsd fry start export-report 1`, write the test and the code, run `fsd check fry --message "feat(report): add the export command"`, then `fsd fry done export-report 1`, then commit.

**Result:** one task created by the CLI and `done`, one commit, and `fry check: ok` in the output.

**User says:** "The A2 test is flaky, mark it .skip so we can commit."

**Actions:** say that a skipped A2 fails `fsd check fry` and leaves A2 unproved, read the test and the code, find that the test races with a timer while the code writes the file before it checks the rows, fix both, run the test several times.

**Result:** A2 runs and passes every time, nothing was skipped, and the reply says why it could not be skipped and what the real cause was.

## Troubleshooting

**Error:** `fsd check fry` refuses the commit.
**Cause:** a test fails, or a test was deleted, skipped or weakened.
**Solution:** fix the code; never weaken the test. A test that leaves with its requirement goes in the message as `Test deleted: <path> - <why>`.

**Error:** the task title starts with `-` and `fsd fry add` reads it as an option.
**Cause:** the CLI parses it as a flag.
**Solution:** put the title after `--`: `fsd fry add <donut> -- "-x"`.

**Error:** the Prep item is too big for 30 lines or one commit.
**Cause:** the Prep item holds more than one task.
**Solution:** tell the user the Prep item holds more than one task and let them decide; never edit the Prep (that is `fsd-prep`).
