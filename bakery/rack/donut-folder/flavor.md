# Flavor (SPEC): donut-folder

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: craving.md#expected-result — a delivery is one folder from its first step to the fridge

**Approved**: 2026-12-23 - user: "flavor aprovado" - sha: eebfd2b6ab86

## Behavior

`fsd donut new "<title>"` is the first step of every delivery: it creates `bakery/bench/<donut>/donut.yaml` (`title`, `status: planning`, `createdAt`, `updatedAt`) and nothing else. Every stage document lives in that folder: `craving.md`, `flavor.md`, `rise.md`, `prep.md`, `proofs.md`, `taste.md`, the donut's own `decisions.md`, and its Frys under `fry/` as `fry/<NN>-<slug>.yaml`. The folder moves whole: `bench` → `rack` → `fridge`. `bakery/kitchen/` keeps only `rules.md`, `settings.md`, `context.md` and the project-wide `decisions.md`.

Status lives in `donut.yaml`: `planning` (Craving to Prep approval), `in_progress`, `done`, `archived`, `declined`. `fsd approve prep` moves `planning` to `in_progress`. `fsd approve craving` with `not now` or `do not build` sets `declined` and moves the folder to `bakery/fridge/`. `prep.md` has no frontmatter; the stage skills copy each template into the folder. `fsd donut list --json` goes to `schema: 2`, since a reader of `schema: 1` does not know `planning` or `declined`.

The Craving verdicts are `bake`, `smaller`, `not now`, `do not build`. A `**Verdict**: build` already written reads as `bake`.

The Rise's `## Landing` decisions go to `bakery/bench/<donut>/decisions.md` as `## AD-<NNN>` from `AD-001`. Only a decision the Rise marks `(project)` and the user accepts goes to `bakery/kitchen/decisions.md`.

`fsd donut discard <donut>` removes a donut of the `bench`, whole, only with `--yes`. `fsd donut migrate` moves every donut of the old layout to the new one and can run again with nothing to do.

## Inputs

- `fsd donut new "<title>"`, `fsd donut discard <donut> [--yes]`, `fsd donut migrate`.
- `fsd approve craving <donut> --verdict <bake|smaller|not now|do not build> --why "<why>" --user "<words>"`.
- Old layout: a folder `bakery/kitchen/<slug>/`, a `prep.md` with frontmatter, or a `fry-<NN>-<slug>.yaml` at the root of a donut folder.

## Outputs and messages

- `donut new`: `created bakery/bench/<donut>/donut.yaml`, exit 0.
- `donut list --json`: `schema: 2`, each donut with `status` one of `planning`, `in_progress`, `done`, `archived`, `declined`.
- `discard` without `--yes`: `would remove bakery/bench/<donut>/ (<n> files) (run: fsd donut discard <donut> --yes)`, exit 1, nothing removed. With `--yes`: `removed <donut>`, exit 0. Outside the bench: `donut <donut> is in bakery/<dir>: discard works only in bakery/bench`, exit 1.
- Declined Craving: `craving approved: sha <12 hex>` then `moved <donut> to bakery/fridge`, exit 0; the Verdict, the status and the move are one transaction. On a donut in the fridge: `donut <donut> is in bakery/fridge (run: fsd donut new "<new title>")`, exit 1.
- `donut takeout` of a `planning` donut: `donut <donut> is planning: approve the Prep first (run: fsd approve prep <donut>)`, exit 1.
- `migrate`: one line `migrated <donut>` per donut changed, then `migrate: <n> donut(s)`; with nothing to move, `migrate: nothing to do`, exit 0. A renamed file adds `kept <path> as <new path>`. A donut that cannot move (a sub-folder or a link in its Kitchen folder, a failed write) prints `not migrated <donut>: <reason>` and is undone; the other donuts go on and the command exits 1.
- Any other `fsd donut`, `fsd fry`, `fsd check` or `fsd approve` command on a donut in the old layout: `donut <donut> uses the old layout (run: fsd donut migrate)`, exit 1, nothing written. `fsd donut list` lists it and prints the same line on stderr.
- `--verdict build` in `fsd approve`: `--verdict needs bake, smaller, not now or do not build`, exit 1.

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | discard removes anything outside `bakery/bench/<donut>/` | A6 |
| N2 | migrate overwrites a file: an existing destination gets the first free suffix from `-2` (`flavor-2.md`, `flavor-3.md`) | A9 |
| N3 | a donut has files in two places after migrate | A8 |
| N4 | migrate moves or edits an entry of `bakery/kitchen/decisions.md` | A10 |

## External behavior

None - only local files under `bakery/` are read, written and moved.

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Who runs `fsd donut new` for a new delivery | the Expediter, with the user's title, before the Craving, only for a new delivery (no donut folder yet) | the donut is the first step | y - Q12 |
| `donut list --json` | goes to `schema: 2`; `status` gains `planning` and `declined` | a new status value breaks a reader of `schema: 1` | y - Q13 |
| A Kitchen slug with no bench folder | migrate makes it a `planning` donut in the bench, or `declined` in the fridge when its Verdict declines | it keeps every document | y - Q14 |
| Old `prep.md` frontmatter | migrate writes it to `donut.yaml` and removes it from `prep.md` | the approval sha already leaves the frontmatter out | y - Q15 |
| Empty `bakery/kitchen/<slug>/` after migrate | removed | N3 | y - Q16 |

**Open questions:** none

## Answers

- Q1 identity: "donut.yaml (Recommended)" - A1
- Q2 planning and declined: "planning + declined (Recommended)" - A2, A4
- Q3 how to build it: "Pelo fluxo do produto (Recommended)" - Out of scope
- Q4 extras: "Migração automática, fsd donut discard, decisions tambem tera um arquivo por donut, aplicando somente decisoes locais no decision do donut. decisionos gerais ficam na decisions.md geral" - A5, A6, A8
- Q5 when in_progress: "fsd approve prep (Recommended)" - A3
- Q6 who moves a declined donut: "O próprio fsd approve (Recommended)" - A4
- Q7 discard confirmation: "Exige --yes (Recommended)" - A6
- Q8 local or project decision: "Local por padrão (Recommended)" - A5
- Q9 migration: "fsd donut migrate (Recommended)" - A8
- Q10 must never: "aceitar 1,3,4 e a 2 parcialmente: se o destino existe, adiciona sufixo `-2`" - N1 to N4
- Q11 bake: "Entra aqui" - A11
- Q12 who runs donut new: "se for tarefa nova, sim" - Assumptions
- Q13 list schema: "schema 2" - Assumptions, A2
- Q14 Kitchen-only slug: "sim" - Assumptions
- Q15 old frontmatter: "sim" - Assumptions
- Q16 empty Kitchen folder: "sim" - Assumptions
- Q17 suffix taken: "se ha um -2 existente, itere para -3, -4 e assim por diante. isso deve ser scriptado" - N2, A9
- Q18 declined move: "faca o recomendado" - A4
- Q19 takeout of planning: "concordo" - A13
- Q20 migrate failure: "use `not migrated <donut>: <reason>`" - A14

## Acceptance

### A1 A delivery starts with fsd donut new

WHEN the user runs `fsd donut new "Export report"` THEN fsd SHALL create only `bakery/bench/export-report/donut.yaml` with `status: planning`, print `created bakery/bench/export-report/donut.yaml` and exit 0.

### A2 Every stage reads and writes the donut folder

WHEN a donut is in `planning` THEN `fsd check craving|flavor|rise` and `fsd approve craving|flavor` SHALL read `bakery/bench/<donut>/<stage>.md`, `fsd donut list` SHALL show it as `<donut>  planning  0/0`, and `fsd donut list --json` SHALL print it with `schema: 2` and `status: planning`.

### A3 Approving the Prep starts the execution

WHEN `fsd approve prep <donut>` writes the approval on a `planning` donut THEN fsd SHALL set `status: in_progress` in `donut.yaml`.

### A4 A declined Craving goes to the fridge

WHEN `fsd approve craving <donut>` runs with `--verdict "not now"` or `"do not build"` THEN fsd SHALL write the `**Verdict**`, set `status: declined`, move the folder to `bakery/fridge/<donut>/` in one transaction and print `moved <donut> to bakery/fridge`, exit 0; a failure SHALL leave the donut as it was.
- a donut already in the fridge → `donut <donut> is in bakery/fridge (run: fsd donut new "<new title>")`, exit 1

### A5 Rise decisions are local unless marked project

WHEN the user accepts a Rise THEN the `fsd-rise` skill SHALL append each `## Landing` decision to `bakery/bench/<donut>/decisions.md`, and only those marked `(project)` and accepted by the user to `bakery/kitchen/decisions.md`.

### A6 Discard removes the bench folder only with --yes

IF `--yes` is missing THEN `fsd donut discard <donut>` SHALL print `would remove bakery/bench/<donut>/ (<n> files) (run: fsd donut discard <donut> --yes)`, remove nothing and exit 1; WITH `--yes` it SHALL remove only `bakery/bench/<donut>/` and print `removed <donut>`.
- a donut in the rack or the fridge → `discard works only in bakery/bench`, exit 1

### A7 Frys live under fry/

WHEN `fsd fry add <donut> "<title>"` runs THEN fsd SHALL create `bakery/bench/<donut>/fry/<NN>-<slug>.yaml`, and `fsd donut takeout` SHALL move the whole folder, `fry/` included, to `bakery/rack/`.

### A8 migrate leaves one folder per donut

WHEN `fsd donut migrate` runs THEN every `bakery/kitchen/<slug>/` document SHALL move into the donut's folder, wherever it is, every root `fry-<NN>-<slug>.yaml` SHALL move to `fry/<NN>-<slug>.yaml`, and no file of the donut SHALL remain in `bakery/kitchen/<slug>/`; a second run SHALL print `migrate: nothing to do`.

### A9 migrate never overwrites

IF the destination of a moved file exists THEN `fsd donut migrate` SHALL write it with the first free suffix `-2`, `-3`, … before the extension, chosen by the CLI, and print `kept <path> as <new path>`.

### A10 migrate leaves the project decisions alone

WHEN `fsd donut migrate` runs THEN `bakery/kitchen/decisions.md` SHALL be byte for byte the same.

### A11 The verdict is bake

WHEN `fsd approve craving` gets `--verdict build` THEN it SHALL print `--verdict needs bake, smaller, not now or do not build` and exit 1, and `fsd check craving --approved` SHALL accept a `**Verdict**: build` line already written as `bake`.

### A12 Old layout stops the other commands

IF a donut is in the old layout THEN `fsd fry`, `fsd check`, `fsd approve` and `fsd donut new|takeout|archive|discard` SHALL print `donut <donut> uses the old layout (run: fsd donut migrate)`, write nothing and exit 1.

### A13 A planning donut is not taken out

IF a donut is in `planning` THEN `fsd donut takeout <donut>` SHALL print `donut <donut> is planning: approve the Prep first (run: fsd approve prep <donut>)`, move nothing and exit 1.

### A14 A donut that cannot migrate is undone

IF a donut cannot be moved by `fsd donut migrate` THEN fsd SHALL undo that donut, print `not migrated <donut>: <reason>`, go on with the other donuts and exit 1.
