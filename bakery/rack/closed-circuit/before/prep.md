# Prep (PLAN): Closed circuit

- Stage: Prep
- Owner: Architect
- Source: rise.md#risks — the injected command that may not run, the takeout that writes what it compares, and every test that closes a stage

**Approved**: 2026-12-26 - user: "aceito a execucao de tudo de forma autonoma" - sha: 57ce835f1850

## Delivery order

### 1 Opening a skill leaves a record, and the approval carries it

Closes: A1, A5
`fsd called`, the call kept per session, and the approval written with its record in one transaction.

### 2 No stage closes without its skill, and none asks for words

Closes: A2, A3, A8
The four approvals, `fry done` and `fry skip`, and the gate of the takeout; `--user` leaves, `approve rise` arrives.

### 3 Each stage waits for the one before and hands over to the next

Closes: A4, A9, A10
One file makes every refusal of the circuit, with the skill to call.

### 4 A missing skill is told before the work

Closes: A6
The warning in `fsd called` and `fsd donut new`.

### 5 A donut begun before is redone with its records kept

Closes: A7
`fsd donut redo`, one transaction.

### 6 The skills are the circuit

Closes: A11, A12
The expediter as the workflow, the record line in the seven skills, the handover at the end of each one, no maximum of lines; docs and changelog.

### 7 It holds in Claude Code

Closes: A13
A real session in the auto mode and a typed one, in a project installed with `fsd install skill`; then this donut goes through its own circuit.

## Proofs

Run cli: `node --import ./team/setup/test-env.mjs --import tsx --test --test-reporter=spec src/cli/commands/circuit.test.ts src/cli/commands/donutRedo.test.ts src/cli/commands/circuitSkills.test.ts`
Build: `npm run build`; `npm run typecheck:tests`; `npm run format:check`; `npm run check:docs`; `npm run check:paths`; `team/setup/check-skill-versions origin/develop`; `npm test`

A1: run cli | ✔ A1 opening a skill records it
A2: run cli | ✔ A2 a stage does not close without its skill
A3: run cli | ✔ A3 a stage done with its skill closes
A4: run cli | ✔ A4 a refusal names the skill to call
A5: run cli | ✔ A5 the donut shows which skill did each stage
A6: run cli | ✔ A6 a missing skill is told before the work
A7: run cli | ✔ A7 a donut begun before is redone with its records kept
A8: run cli | ✔ A8 no approval asks for the words of the user
A9: run cli | ✔ A9 a stage waits for the one before
A10: run cli | ✔ A10 a closed stage hands over
A11: run cli | ✔ A11 the expediter is the workflow
A12: run cli | ✔ A12 no stage sets a maximum of lines
A13: `team/setup/skill-opens check --donut closed-circuit`

## Files touched

- new: `src/cli/core/{stages,calls,reachable}.ts`, `src/cli/engine/{donutWrite,donutRedo}.ts`, `src/cli/commands/called.ts`, their tests, `team/setup/skill-opens`
- changed: `src/cli/fsd.ts`, `src/cli/commands/{approve,check,donut}.ts`, `src/cli/core/{approval,cravingCheck,flavorCheck,prepCheck,riseCheck,takeoutCheck,donutFiles,scope}.ts`, `src/cli/plan/donut.ts`
- changed: `src/skills/*/SKILL.md` and `templates/`, `docs/templates/`, `docs/`, `README.md`, `CHANGELOG.md`, `src/evals/`
- changed: the tests that close a stage today

## Out of scope

- what each skill teaches about its stage, beyond the line limit, the record and the handover
- matching a task to its item of the Prep
- reopening the later stages when an earlier one is approved again
