
# Prep (PLAN): expediter

- Stage: Prep
- Owner: Architect
- Size limit: 60 lines
- Source: rise.md#risks — one approvalSha for writer and gates, approval written under the title, read-only probes

**Approved**: 2026-12-22 - user: "pode seguir e tomar decisoes por si so" - sha: bc691c86686f

## Delivery order

### 1 Approve a Flavor and check it with --approved

Closes: A1, A3, A5, A6, A7
`approval.ts` (sha, parse, write), `fsd approve flavor`, `fsd check flavor --approved`.

### 2 Approve the Craving and the Prep

Closes: A2, A4
`fsd approve craving` with `--verdict` and `--why`, `fsd approve prep` under the title; `--approved` on both checks.

### 3 The downstream gates judge the sha

Closes: A8, A9
`approvalState` in rise, prep and takeout; each problem names its file.

### 4 The donut is optional

Closes: A10, A11
A kitchen listing and `[donut]` in `fsd approve` and every stage check.

### 5 The stage skills approve through the CLI

Closes: A13
`fsd-craving`, `fsd-flavor`, `fsd-prep`, their templates and the gate hints name `fsd approve`.

### 6 The expediter skill

Closes: A12
`src/skills/fsd-expediter/SKILL.md` with the ordered table and the stop rules; glossary and architecture.

## Proofs

Run unit: `node --import ./team/setup/test-env.mjs --import tsx --test --test-reporter=spec "src/cli/**/*.test.ts"`
Build: `npm run build`; `npm run typecheck:tests`; `npm run format:check`; `npm test`

A1: run unit | ✔ A1 approve writes the line with its sha
A2: run unit | ✔ A2 approve refuses a document that fails its check
A3: run unit | ✔ A3 approve needs the user's words
A4: run unit | ✔ A4 approve craving writes the verdict
A5: run unit | ✔ A5 check with approved passes on the approved text
A6: run unit | ✔ A6 check with approved refuses a changed document
A7: run unit | ✔ A7 check without approved is unchanged
A8: run unit | ✔ A8 approvals of before still count downstream
A9: run unit | ✔ A9 downstream gates refuse a changed approved document
A10: run unit | ✔ A10 the donut is optional with one in progress
A11: run unit | ✔ A11 the donut is required otherwise
A12: run unit | ✔ A12 the expediter runs the first broken stage
A13: run unit | ✔ A13 the stage skills approve through the CLI

## Files touched

- `src/cli/core/approval.ts` — new: sha, parse and write of the approval line.
- `src/cli/commands/approve.ts` — new: `fsd approve`.
- `src/cli/commands/check.ts`, `src/cli/fsd.ts` — `--approved`, `[donut]`, the problem's file.
- `src/cli/core/flavorCheck.ts`, `cravingCheck.ts`, `prepCheck.ts`, `riseCheck.ts`, `takeoutCheck.ts` — sha suffix, `approvalState`.
- `src/cli/core/bakery.ts` — the donuts in progress.
- `src/skills/fsd-craving|fsd-flavor|fsd-prep/` and `docs/templates/` — `fsd approve`.
- `src/skills/fsd-expediter/SKILL.md` — new.
- `docs/GLOSSARY.md`, `docs/FSD-ARCHITECTURE.md`, `README.md` — the Expediter and the new commands.

## Out of scope

Staleness across stages; the Rise's cold read sha; the team flow.
