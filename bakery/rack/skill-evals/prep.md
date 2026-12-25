# Prep (PLAN): Skill evals

- Stage: Prep
- Owner: Architect
- Size limit: 60 lines (body, without this header block)
- Source: rise.md#risks — graders never look for text the skill itself holds, and every run records its cost

**Approved**: 2026-12-24 - user: "siga autonomamente ate o fim desse donut" - sha: 31657ac21486

## Delivery order

### 1 One skill is measured and its cost recorded

Closes: A1, A3, A5, A6, A7, A9
The plugin, the shared world script, `skill-evals run|add|work|check` and the 5 scenarios of `fsd-craving`; the pilot is recorded.

### 2 The 9 skills have their starting result on the two models

Closes: A2, A4
The other 40 scenarios, the old `evals.json` gone, and the `before` round recorded with the skills untouched.

### 3 A version that does not grow by one step is refused

Closes: A8
`check-skill-versions` and its step in the `docs` job.

### 4 The reviewed skills behave

Closes: A10, A11, A12
The review of the 9 skills, the known misbehaviors, the Craving without a line limit, the versions, and the `after` round compared with the first.

## Proofs

Run cases: `node --import ./team/setup/test-env.mjs --test --test-reporter=spec team/bin/skill-cases.test.mjs`
Run records: `node --import ./team/setup/test-env.mjs --test --test-reporter=spec team/bin/skill-evals.test.mjs`
Run versions: `node --import ./team/setup/test-env.mjs --test --test-reporter=spec team/bin/check-skill-versions.test.mjs`
Build: `npm run build`; `npm run typecheck:tests`; `npm run format:check`; `npm run check:docs`; `npm run check:paths`; `npm test`

A1: run cases | ✔ A1 the skills load as one plugin outside the package
A2: run cases | ✔ A2 each skill has at least 5 scenarios
A3: run cases | ✔ A3 every world builds its own project
A4: run cases | ✔ A4 the scenarios go past the answer
A5: run records | ✔ A5 the results of each model are kept apart
A6: run records | ✔ A6 two cost records per skill
A7: run records | ✔ A7 no spend is left out
A7: `team/setup/skill-evals check --donut skill-evals`
A8: run versions | ✔ A8 versions grow soberly
A8: `team/setup/check-skill-versions origin/develop`
A9: run records | ✔ A9 nothing calls a model by itself
A10: `team/setup/skill-evals compare --donut skill-evals --known`
A11: `team/setup/skill-evals compare --donut skill-evals`
A12: run cases | ✔ A12 the Craving has no fixed number of lines

## Files touched

- `src/.claude-plugin/plugin.json`, `src/evals/` — the plugin, the shared world and the scenarios.
- `team/setup/skill-evals`, `team/setup/check-skill-versions`, `team/bin/*.test.mjs` — the commands and their tests.
- `src/skills/*/` — the reviewed text, the versions, `evals/` removed.
- `team/bin/skill-frontmatter.test.mjs`, `src/cli/commands/donutFolder.test.ts` — read the new scenarios.
- `docs/templates/`, `CONTRIBUTING.md`, `AGENTS.md`, `CHANGELOG.md`, `.github/workflows/regression.yml`, `.gitignore` — the new format, the Craving limit, the version check, the results folder.

## Out of scope

The donut `closed-circuit`; the line limits of the other documents, only judged in the review notes; pushing the branch.
