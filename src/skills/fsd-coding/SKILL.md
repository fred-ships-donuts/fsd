---
name: fsd-coding
description: How the agent behaves while it writes or changes code in an fsd delivery, asking instead of assuming, writing the least code the Step needs, changing only what the Step names and turning the Step into a check that runs before the work is called done. Use when writing, changing or fixing code for a Step (fsd-step), a bug fix or a refactor in a project that uses fsd. Do NOT use for writing the chain documents (fsd-craving to fsd-taste), for architecture or design decisions (the Rise), or for documentation-only changes. Triggers on "implement", "write the code", "fix the bug", "refactor", "build the step", "change the code".
license: Proprietary. See LICENSE
metadata:
  author: Frederico Jacobi
  version: 1.0.0-alpha.2
---

# fsd-coding — how to write code in a delivery

Four rules for the agent while it codes. They hold for every Step; `fsd-step` points here. Each step ends with the check that shows its rule was kept.

## Instructions

### Step 1: Ask before you assume

- Say every assumption out loud. When a request can be read two ways, name both and ask: never pick one in silence.
- When something is unclear, stop and say what is unclear. When a simpler way exists, or the request looks wrong, say so.

**Expected result (check):** before the first edit, the reply lists the assumptions, or says there are none.

### Step 2: Turn the Step into a check

- Turn the Step into a check before you code: "fix the bug" becomes "a test that fails now and passes after"; "add a validation" becomes "tests for the invalid inputs"; "refactor" becomes "the same tests pass before and after".
- Name a test that proves a Flavor item after the item (`A1 …`), so `fsd check taste` finds it.
- For more than one change, write the plan as `1. <change> — check: <command>` before you start.

**Expected result (check):** a test or command exists that fails now, or a plan line per change.

### Step 3: Write the least code that does the Step

- Only what the Step asks: no extra feature, no option nobody asked for, no abstraction used once, no handling of a case that cannot happen.
- If the change came out long, look for the short one before you commit.

**Expected result (check):** every new function, option and branch is needed by the Step's `Do` or `Done when`.

### Step 4: Change only what the Step names

- Do not "improve" the code next to the change: not its names, comments, format or structure. Keep the file's style.
- Remove what your change left unused (an import, a variable); leave the old dead code alone and mention it instead.

**Expected result (check):** every line of the diff traces back to the Step. `git diff` has no line you cannot explain by it.

### Step 5: Run the check

Run the Step's `Done when` and `fsd check step` before the commit.

**Expected result (check):** the Step's `Done when` ran and passed, and `fsd check step` printed `step check: ok` before the commit.

## Examples

**User says:** "Build the step: `report export` refuses an empty report" (`Done when`: exit 1 and no file).

**Actions:**
- Step 1: "Assumption: an empty report means zero data lines; a report with only a header is empty too. Right?"
- Step 2, before the code: `A2 empty report is refused` fails now (the command writes an empty file).
- Steps 3 and 4: one `if` in `src/report/export.ts` and the message the Flavor gives; the CSV writer next to it is untouched, even if its names could be better (mention it instead).
- Step 5: `A2` passes, `fsd check step --message "fix: …"` prints `step check: ok`, then the commit.

**Result:** a diff of a few lines, every one explained by the Step, and one commit.

## Troubleshooting

**Error:** the request can be read two ways.
**Cause:** the Step or the user left a choice open.
**Solution:** name both readings and ask; never pick one in silence.

**Error:** the diff has lines the Step does not explain.
**Cause:** nearby code was "improved", or code was added for a case nobody asked for.
**Solution:** revert those lines; mention old dead code instead of removing it.

**Error:** there is no way to check the Step.
**Cause:** the Step has no `Done when` you can run.
**Solution:** write the check first (a failing test, or the command and its expected output) and say it in the reply before coding.

## Origin

The four rules are written for fsd from the ideas of the `coding-guidelines` skill of agent-skills (Tech Leads Club, github.com/tech-leads-club/agent-skills), whose source names the "Karpathy Guidelines". No text was copied: that skill has no license.
