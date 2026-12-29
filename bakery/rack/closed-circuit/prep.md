# Prep (PLAN): Closed circuit

- Stage: Prep
- Owner: Architect
- Source: rise.md#risks — 7 tasks are already closed, a run is of the text it ran on, and the evals follow the defaults of Anthropic

**Approved**: 2026-12-26 - sha: 41421cdace87

## Delivery order

The 7 tasks closed before the reopening stay as history. The tasks of all the open items are created before the first is built. They are built one at a time, in this order: a task is started only when the one before is done, with its code, its tests, its texts and `fsd check fry` ok. None is left half way or built together with another. What stops a task stops the donut, and the user is told. The evals come last: any skill changed after them has them run again.

### 1 A stage closes, waits and hands over with no record

Closes: A3, A8, A9, A10, A24
The code is there: `fsd called`, the record and `fsd donut redo` are out. The tests that stay go to a file of their own, the old ones leave with their reason, and a donut with the old keys is read as any other.

### 2 The workflow is drawn and no skill counts lines

Closes: A11, A12
Built by the old task 6; nothing new to build.

### 3 The refusals and the takeout do their part

Closes: A4, A20, A23
Every refusal names the skill, a Taste of other code is refused, and `fsd donut takeout` ends a donut only with `--yes`.

### 4 fsd-bakery-donuts leaves the project

Closes: A21
The skill, its link, its evals and every text that names it go. `fsd-prep` reads the Kitchen; the cases still useful go to the skill that does that work.

### 5 fsd-expediter is the way into every donut

Closes: A6, A14, A17, A30
The description and the body: the ways in, a handoff only when it is of a donut, no command for the user, the install offered, the approvals and the takeout asked.

### 6 The evals run with the defaults of Anthropic

Closes: A31
No case sets its number of runs, `skill-evals run` changes no default, and the proof reads the last report of each case on the texts of now.

### 7 The phrases open the expediter, and only when they should

Closes: A28
`skill-creator` writes the 20 phrases and reviews the ones of the project; the user sees the list; its optimization runs on the description.

### 8 "Start building" goes on from a saved conversation

Closes: A16
The first behavior case, since nobody has tried a saved conversation here. If it does not work, the donut stops and the user is told.

### 9 The other situations hold, and the old cases too

Closes: A15, A18, A19, A25, A26, A27, A29, A32
The cases of the other 7 situations, made with `skill-creator`, and the 9 cases the expediter had. The user sees the phrases before they run.

## Proofs

Run cli: `node --import ./team/setup/test-env.mjs --import tsx --test --test-reporter=spec src/cli/commands/stages.test.ts src/cli/commands/circuitSkills.test.ts src/cli/commands/checkTakeout.test.ts src/cli/commands/donut.test.ts`
Run team: `node --test --test-reporter=spec team/bin/skill-cases.test.mjs team/bin/skill-evals.test.mjs`
Build: `npm run build`; `npm run typecheck:tests`; `npm run format:check`; `npm run check:docs`; `npm run check:paths`; `team/setup/check-skill-versions origin/develop`; `npm test`

A3: run cli | ✔ A3 a stage with no problem closes
A4: run cli | ✔ A4 a refusal names the skill to call
A6: run cli | ✔ A6 a missing skill is told before the work
A8: run cli | ✔ A8 no approval asks for the words of the user
A9: run cli | ✔ A9 a stage waits for the one before
A10: run cli | ✔ A10 a closed stage hands over
A11: run cli | ✔ A11 the expediter is the workflow
A12: run cli | ✔ A12 no stage sets a maximum of lines
A14: run cli | ✔ A14 the expediter is the entry of all work on a donut
A15: `team/setup/skill-evals passed --donut closed-circuit --item A15`
A16: `team/setup/skill-evals passed --donut closed-circuit --item A16`
A17: run cli | ✔ A17 no skill sends the user to type a command
A17: `team/setup/skill-evals passed --donut closed-circuit --item A17`
A18: `team/setup/skill-evals passed --donut closed-circuit --item A18`
A19: `team/setup/skill-evals passed --donut closed-circuit --item A19`
A20: run cli | ✔ A20 a Taste of other code does not count
A21: run cli | ✔ A21 fsd-bakery-donuts left the product
A23: run cli | ✔ A23 a donut does not end with no --yes
A24: run cli | ✔ A24 nothing certifies the call of a skill
A25: `team/setup/skill-evals passed --donut closed-circuit --item A25`
A26: `team/setup/skill-evals passed --donut closed-circuit --item A26`
A27: `team/setup/skill-evals passed --donut closed-circuit --item A27`
A28: `team/setup/skill-evals passed --donut closed-circuit --item A28`
A29: `team/setup/skill-evals passed --donut closed-circuit --item A29`
A30: run cli | ✔ A30 the agent approves alone only when clearly asked
A31: run team | ✔ A31 the evals run with the defaults of claude plugin eval
A32: `team/setup/skill-evals passed --donut closed-circuit --item A32`

## Files touched

- new: `src/cli/commands/stages.test.ts` (in place of `circuit.test.ts`), the cases of the 8 situations in `src/evals/fsd-expediter/`, the reports in the folder of the donut
- changed: `src/cli/commands/{donut,check}.ts`, `src/cli/plan/donut.ts`, `src/cli/core/takeoutCheck.ts`, `src/cli/fsd.ts` and their tests
- changed: `src/skills/fsd-{expediter,prep,fry,taste,flavor,rise}/SKILL.md`, `team/setup/skill-evals`, `team/bin/skill-{cases,evals}.test.mjs`, the `prompt.md` of the old cases
- changed: `README.md`, `CHANGELOG.md`, `docs/`
- removed: `src/skills/fsd-bakery-donuts/`, `src/evals/fsd-bakery-donuts/`, `src/cli/commands/circuit.test.ts`

## Out of scope

- the evals of the other skills, the own measures of `skill-evals`, `fsd update skill` with a skill that left, and a Prep written again with old tasks closed: pending items in the memory of the project
