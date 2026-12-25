
# Prep (PLAN): Donut folder

- Stage: Prep
- Owner: Architect
- Size limit: 60 lines
- Source: rise.md#risks — the new reader, A12 and migrate land together, then migrate moves this donut; every stage skill changes with them

**Approved**: 2026-12-24 - user: "prep aprovado" - sha: 9090f8ada06a

## Delivery order

### 1 One folder per donut, and migrate to it

Closes: A2, A7, A8, A9, A10, A12, A14
`donut.yaml`, `stagePath`, `fry/`, `oldLayout` first, `fsd donut migrate` with `freeName`; then `fsd donut migrate` moves this donut.

### 2 A delivery starts with fsd donut new and plans until the Prep

Closes: A1, A3, A13
`donut new` writes only `donut.yaml` with `planning`; `fsd approve prep` sets `in_progress`; takeout refuses `planning`.

### 3 The Craving verdict is bake, and a declined one goes to the fridge

Closes: A4, A11
`bake` written, `build` read as `bake`; Verdict, `declined` and the move in one transaction.

### 4 Discard a donut of the bench

Closes: A6
`fsd donut discard <donut> [--yes]`, only a real folder under `bakery/bench/`.

### 5 The stage skills use the donut folder

Closes: A5
Every stage skill reads and writes `bakery/<dir>/<donut>/`; `fsd-expediter` runs `fsd donut new` first for a new delivery; `fsd-rise` step 8 writes local and `(project)` decisions; `fsd-bakery-donuts` reads `schema: 2`.

## Proofs

Run unit: `node --import ./team/setup/test-env.mjs --import tsx --test --test-reporter=spec "src/cli/**/*.test.ts"`
Build: `npm run build`; `npm run typecheck:tests`; `npm run format:check`; `npm test`

A1: run unit | ✔ A1 donut new creates only donut.yaml in planning
A2: run unit | ✔ A2 every stage reads and writes the donut folder
A3: run unit | ✔ A3 approving the Prep starts the execution
A4: run unit | ✔ A4 a declined Craving goes to the fridge
A5: run unit | ✔ A5 the rise skill writes local and project decisions
A6: run unit | ✔ A6 discard removes the bench folder only with yes
A7: run unit | ✔ A7 frys live under fry
A8: run unit | ✔ A8 migrate leaves one folder per donut
A9: run unit | ✔ A9 migrate never overwrites
A10: run unit | ✔ A10 migrate leaves the project decisions alone
A11: run unit | ✔ A11 the verdict is bake
A12: run unit | ✔ A12 old layout stops the other commands
A13: run unit | ✔ A13 a planning donut is not taken out
A14: run unit | ✔ A14 a donut that cannot migrate is undone

## Files touched

- `src/cli/core/donutFiles.ts` — `donut.yaml` model, `fry/` names, `freeName`.
- `src/cli/core/bakery.ts` — `stagePath`, `oldLayout`, statuses per folder, kitchen in `locateDonut` and `listDonuts`, `donutsInProgress`.
- `src/cli/commands/donut.ts`, `src/cli/plan/donut.ts`, `src/cli/engine/donutRun.ts` — `new`, `discard`, `migrate`, takeout of `planning`, `schema: 2`.
- `src/cli/commands/approve.ts`, `src/cli/commands/check.ts`, `src/cli/fsd.ts` — `stagePath`, async declined move, `bake`.
- `src/cli/core/approval.ts`, `cravingCheck.ts` — `bake` and `build`.
- `src/skills/fsd-*/SKILL.md`, their templates and evals — the donut folder.
- `docs/spec/donut/flavor.md`, `docs/FSD-DIRECTORY-STRUCTURE.md`, `docs/ARCHITECTURE.md`, `README.md` — the new layout.

## Out of scope

The gate that accepts `escalated - user: "<pending>"` in `fsd check rise`; signed approvals.
