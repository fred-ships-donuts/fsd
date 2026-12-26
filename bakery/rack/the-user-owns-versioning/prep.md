# Prep (PLAN): The user owns versioning

- Stage: Prep
- Owner: Architect
- Size limit: 60 lines (body, without this header block)
- Source: rise.md#risks — stale `dist/`, graders that ask for commits, and a rule that only the measure can prove

**Approved**: 2026-12-26 - user: "aprovado o prep, pode começar a construir" - sha: 0f9501794594

## Delivery order

### 1 The proofs close a delivery without git

Closes: A6, A11
`fsd check taste` writes the code id, `fsd check takeout` compares it, and a finding closes with a test that exists.

### 2 A weakened test is refused without git

Closes: A7, A8, A9
The accepted state, written by `fry add` and `fry start`, compared by `fsd check fry` and by the takeout.

### 3 A whole delivery runs where git does not exist

Closes: A1, A2
From `donut new` to the takeout with a `git` in `PATH` that fails; `core/git.ts` is deleted.

### 4 The rule comes with the skills

Closes: A5, A10
The installation writes `.claude/rules/versioning.md` and no longer touches the `.gitignore`.

### 5 No text of the product mentions versioning

Closes: A3
Skills, templates, help, messages, README and package cleaned; `dist/` emptied before each build.

### 6 The agent does not commit by its own will

Closes: A4
The rule enters the project of the scenarios, the graders stop asking for commits, and the 10 cases run 3 times each on Opus 5.6.

## Proofs

Run cli: `node --import ./team/setup/test-env.mjs --import tsx --test --test-reporter=spec src/cli/commands/checkCode.test.ts src/cli/commands/acceptedState.test.ts src/cli/commands/wholeDelivery.test.ts src/cli/plan/rule.test.ts src/cli/packageText.test.ts`
Build: `npm run build`; `npm run typecheck:tests`; `npm run format:check`; `npm run check:docs`; `npm run check:paths`; `team/setup/check-skill-versions origin/develop`; `npm test`

A1: run cli | ✔ A1 a delivery reaches the takeout with no git
A2: run cli | ✔ A2 a commit changes no result
A3: run cli | ✔ A3 no text of the package mentions versioning
A4: `team/setup/skill-evals commits --donut the-user-owns-versioning`
A5: run cli | ✔ A5 the rule is installed as a rule
A6: run cli | ✔ A6 old proofs do not close a delivery
A7: run cli | ✔ A7 a weakened test is refused
A8: run cli | ✔ A8 the starting point is not recorded twice
A9: run cli | ✔ A9 a delivery in progress goes on
A10: run cli | ✔ A10 the installation leaves other files alone
A11: run cli | ✔ A11 a finding is closed by a test that exists

## Files touched

- `src/cli/core/` — new `codeFiles.ts`, `acceptedState.ts` and `rule.ts`; `fryCheck.ts`, `proofs.ts` and `takeoutCheck.ts` changed; `git.ts` and `gitignore.ts` deleted.
- `src/cli/commands/check.ts`, `donut.ts`, `src/cli/fsd.ts`, `src/cli/plan/`, `src/cli/engine/verify.ts`, `src/cli/wizard/` — commands, help, installation and their tests.
- `src/skills/` — `fsd-coding`, `fsd-expediter`, `fsd-fry`, `fsd-rise`, `fsd-taste`, one version step each.
- `src/evals/`, `team/setup/skill-evals`, `team/bin/` — the rule in the scenarios, the graders and the new `commits` command, which reads recorded runs and calls no model.
- `docs/spec/`, `docs/templates/`, `README.md`, `CHANGELOG.md`, `package.json` — the new behavior, and the changelog out of the package.

## Out of scope

The `LICENSE`; the donut `closed-circuit`; what the agent does when the user asks for a commit.
