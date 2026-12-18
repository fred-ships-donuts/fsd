---
name: fsd-coding
description: >
  **WORKFLOW SKILL** — How the agent behaves while it writes or changes code in a delivery: it asks instead of
  assuming, writes the least code the Step needs, changes only what the Step names, and turns the Step into a check
  that runs before it calls the work done.
  USE FOR: writing, changing or fixing code for a Step (`fsd-step`), a bug fix or a refactor in a project that uses fsd.
  DO NOT USE FOR: writing the chain documents (`fsd-craving` to `fsd-taste`); architecture or design decisions (the
  Rise); documentation-only changes.
  Triggers: "implement", "write the code", "fix the bug", "refactor", "build the step", "change the code".
license: UNLICENSED
metadata:
  author: Frederico Jacobi
  version: "1.0.0-alpha.1"
---

# fsd-coding — how to write code in a delivery

Four rules for the agent while it codes. They hold for every Step; `fsd-step` points here. Each rule ends with the check
that shows it was kept.

## 1. Ask before you assume

- Say every assumption out loud. When a request can be read two ways, name both and ask: never pick one in silence.
- When something is unclear, stop and say what is unclear. When a simpler way exists, or the request looks wrong, say so.
- **Check:** before the first edit, the reply lists the assumptions, or says there are none.

## 2. The least code that does the Step

- Only what the Step asks: no extra feature, no option nobody asked for, no abstraction used once, no handling of a case
  that cannot happen.
- If the change came out long, look for the short one before you commit.
- **Check:** every new function, option and branch is needed by the Step's `Do` or `Done when`.

## 3. Change only what the Step names

- Do not "improve" the code next to the change: not its names, comments, format or structure. Keep the file's style.
- Remove what your change left unused (an import, a variable); leave the old dead code alone and mention it instead.
- **Check:** every line of the diff traces back to the Step. `git diff` has no line you cannot explain by it.

## 4. A goal you can check

- Turn the Step into a check before you code: "fix the bug" becomes "a test that fails now and passes after"; "add a
  validation" becomes "tests for the invalid inputs"; "refactor" becomes "the same tests pass before and after".
- Name a test that proves a Flavor item after the item (`A1 …`), so `fsd check taste` finds it.
- For more than one change, write the plan as `1. <change> — check: <command>` before you start.
- **Check:** the Step's `Done when` ran and passed, and `fsd check step` printed `step check: ok` before the commit.

## Example

Step: "`report export` refuses an empty report" (`Done when`: exit 1 and no file).

- Rule 1: "Assumption: an empty report means zero data lines; a report with only a header is empty too. Right?"
- Rule 4, before the code: `A2 empty report is refused` fails now (the command writes an empty file).
- Rules 2 and 3: one `if` in `src/report/export.ts` and the message the Flavor gives; the CSV writer next to it is
  untouched, even if its names could be better (mention it instead).
- Rule 4, after: `A2` passes, `fsd check step --message "fix: …"` prints `step check: ok`, then the commit.

## Origin

The four rules are written for fsd from the ideas of the `coding-guidelines` skill of agent-skills (Tech Leads Club,
github.com/tech-leads-club/agent-skills), whose source names the "Karpathy Guidelines". No text was copied: that skill
has no license.
