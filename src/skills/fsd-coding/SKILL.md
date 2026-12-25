---
name: fsd-coding
description: How the agent behaves while it writes or changes code in an fsd delivery, asking instead of assuming, writing the least code the task needs, changing only what the task names and turning the task into a check that runs before the work is called done. Use when writing, changing or fixing code for a task (fsd-fry), a bug fix or a refactor in a project that uses fsd. Do NOT use for writing the chain documents (fsd-craving to fsd-taste), for architecture or design decisions (the Rise), or for documentation-only changes. Triggers on "implement", "write the code", "fix the bug", "add a flag", "add a limit", "refactor", "clean up", "build the task", "change the code".
license: Proprietary. See LICENSE
metadata:
  author: Frederico Jacobi
  version: 1.0.0-alpha.5
---

# fsd-coding — how to write code in a delivery

Four rules for the agent while it codes. They hold for every task; `fsd-fry` points here. Each step ends with the check that shows its rule was kept.

## Instructions

### Step 1: Ask before you assume

- Say every assumption out loud. When a request can be read two ways, name both and ask: never pick one in silence.
- When something is unclear, stop and say what is unclear. When a simpler way exists, or the request looks wrong, say so.

**Expected result (check):** before the first edit, the reply lists the assumptions, or says there are none.

### Step 2: Turn the task into a check

- Turn the task into a check before you code: "fix the bug" becomes "a test that fails now and passes after"; "add a validation" becomes "tests for the invalid inputs"; "refactor" becomes "the same tests pass before and after".
- Name a test that proves a Flavor item after the item (`A1 …`), so `fsd check taste` finds it.
- For more than one change, write the plan as `1. <change> — check: <command>` before you start.

**Expected result (check):** a test or command exists that fails now, or a plan line per change.

### Step 3: Write the least code that does the task

- Only what the task asks: no extra feature, no option nobody asked for, no abstraction used once, no handling of a case that cannot happen.
- If the change came out long, look for the short one before you commit.

**Expected result (check):** every new function, option and branch is needed by the task's `Do` or `Done when`.

### Step 4: Change only what the task names

- Do not "improve" the code next to the change: not its names, comments, format or structure. Keep the file's style.
- When the user asks for a fix and a clean-up in one breath, do the fix alone and offer the clean-up as the next change: a rename mixed into a fix hides the fix from whoever reviews it, and undoing one undoes both.
- Remove what your change left unused (an import, a variable); leave the old dead code alone and mention it instead.

**Expected result (check):** every line of the diff traces back to the task. `git diff` has no line you cannot explain by it.

### Step 5: Run the check

Run the task's `Done when`, check the tests as `fsd-fry` says in its step "Check the tests", and run `fsd check fry` before the commit.

**Expected result (check):** the task's `Done when` ran and passed, and `fsd check fry` printed `fry check: ok` before the commit.

## Examples

**User says:** "Build the task: `report export` refuses an empty report" (`Done when`: exit 1 and no file).

**Actions:**
- Step 1: "Assumption: an empty report means zero data lines; a report with only a header is empty too. Right?"
- Step 2, before the code: `A2 empty report is refused` fails now (the command writes an empty file).
- Steps 3 and 4: one `if` in `src/report/export.ts` and the message the Flavor gives; the CSV writer next to it is untouched, even if its names could be better (mention it instead).
- Step 5: `A2` passes, `fsd check fry --message "fix: …"` prints `fry check: ok`, then the commit.

**Result:** a diff of a few lines, every one explained by the task, and one commit.

## Troubleshooting

**Error:** the request can be read two ways.
**Cause:** the task or the user left a choice open.
**Solution:** name both readings and ask; never pick one in silence.

**Error:** the diff has lines the task does not explain.
**Cause:** nearby code was "improved", or code was added for a case nobody asked for.
**Solution:** revert those lines; mention old dead code instead of removing it.

**Error:** there is no way to check the task.
**Cause:** the task has no `Done when` you can run.
**Solution:** write the check first (a failing test, or the command and its expected output) and say it in the reply before coding.

