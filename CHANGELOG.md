# Changelog

All notable changes to `fsd` (Fred Ships Donuts) are documented in this file.

The format is based on [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### BREAKING

- fsd works as if git did not exist: no command runs, reads or looks for it, and a delivery closes with or without commits.
- `fsd check fry [donut]` compares the code with the last state it accepted, kept in `accepted.json` of the donut, which the first `fsd fry add` or `fsd fry start` records. `--staged`, `--message` and `--message-file` are gone; `--test-deleted "<path> - <why>"` names a test file that left with its requirement. A donut that was in progress needs `fsd fry start <donut> <n>` once.
- `proofs.md` records `Code`, an id of the project's code, in place of `HEAD` and `Tree`, and `fsd check takeout` refuses proofs of other code. An older `proofs.md` needs `fsd check taste` again.
- `Closed` in `taste.md` takes `fixed - <the test that proves it>` or `accepted - <why>`, no longer a commit. `user: "<their words>"` is still read.
- A stage begins only when the one before it is closed; the refusal names the skill to call.
- `fsd donut takeout <donut>` ends a donut only with `--yes`. Without it, the command checks, says what it would move and exits 1: ask the user, then run it again with `--yes`.
- `fsd check takeout` refuses a `taste.md` that does not cite the `Code` of `proofs.md` under `## Checked`: a Taste of other code does not count.
- The skill `fsd-bakery-donuts` left the product: `fsd-expediter` is the way into a donut and `fsd-prep` reads the Kitchen files. Who installed it removes it with `fsd remove skill fsd-bakery-donuts`.
- `fsd approve` no longer takes `--user`: an approval carries the date and the sha. The approvals written before are still read.
- The Rise is approved too, with `fsd approve rise`, and the Prep waits for it.
- The installation no longer changes `.gitignore`; the lines an older version added stay.

### Added

- The skills come with one rule, `.claude/rules/versioning.md`: the agent does no versioning on its own, the user decides. It leaves with the last skill, and a rule the user edited is never changed.
- `bakery/kitchen/decisions.md`: when the user accepts a Rise, `fsd-rise` appends each `## Landing` decision as the next `AD-<NNN>` entry, and `fsd-prep` reads the file with the other Kitchen files, so a one-way decision holds for every later donut.
- The Rise ends its `## Risks` with a security pass: untrusted input reaching a shell, a path or a parser; secrets in output or files; writes outside the project; new dependencies or downloads; permissions.
- Each product skill has `evals/evals.json` with the model behavior that matters, and `npm test` checks their shape.
- `fsd check flavor <donut>` checks the structure of a Flavor before it is presented: EARS acceptance items, Must never, External behavior, Assumptions, Answers and a well-formed approval. The Flavor template, example and the `fsd-flavor` skill follow it. ([#415](https://github.com/fred-ships-donuts/fsd/issues/415))
- `fsd check prep <donut>` checks the Prep against its approved Flavor before it is presented: each delivery item names the Flavor items it closes (`Closes:`), every item is closed and proved, and `## Proofs` names the whole build (`Build:`). `fsd check taste` runs the build too and fails on red. The Tray template, example and the `fsd-tray` skill follow it. ([#416](https://github.com/fred-ships-donuts/fsd/issues/416))
- `fsd check takeout <donut>` is the closing gate of a delivery: the Flavor and the Prep approved, `proofs.md` green at the last code commit, a clean tree, and every Verifier finding closed by a fix or accepted by the user. The Taste's `## Failures` becomes a `## Findings` table, and the `fsd-taste` skill runs the gate before it reports the delivery done. ([#417](https://github.com/fred-ships-donuts/fsd/issues/417))
- `fsd check rise <donut>` checks the Rise against its approved Flavor before it is presented: a verdict under Feasible, the mechanism that prevents each Must never harm, the one-way doors under `## Landing`, and a cold read by a fresh sub-agent with every finding resolved. The Rise template, example and the `fsd-rise` skill follow it. ([#419](https://github.com/fred-ships-donuts/fsd/issues/419))
- `fsd check craving <donut>` checks the Craving before it is presented: an `## Evidence` with the number and its source (or `Unmeasured - …`), a `## Success` whose `Worked if:` carries a number, and a well-formed `**Verdict**`. The Craving template, example and the `fsd-craving` skill follow it; the skill states the verdict and stops for the user. ([#420](https://github.com/fred-ships-donuts/fsd/issues/420))
- `fsd install skill [name...] [--global] [--force]`, `fsd remove skill <name...> [--global]` and `fsd list skill [--json]` do without the wizard what it does, for scripts and agents.
- `installed.json` keeps the `contentHash` of each installed copy, and an upgrade of a copy changed after the install is refused unless `fsd update skill --force`, so local edits are not lost.
- `SECURITY.md`: how to report a vulnerability, what fsd writes and how a run protects your files.
- `fsd approve craving|flavor|rise|prep [donut]` writes the user's approval with the sha of the file, and `--approved` on `fsd check craving`, `flavor`, `rise` and `prep` fails when the file changed after it. The donut can be left out when only one is in progress.
- `fsd-expediter` skill: the workflow of a delivery. It draws the whole flow, finds the first stage that is not closed, hands it to the skill of that stage and stops at each decision of the user. It is the way into every donut, a new session, a handoff of the donut or an approval included, and it steps aside when the work is not of a donut. A handoff written in the middle of a donut begins with the order to call it.
- The agent approves the Flavor, the Rise and the Prep only after the user's yes, or when the user clearly asked it to go on alone. The takeout always asks the user.
- `fsd donut new` warns when the agent cannot call a stage skill.
- Each stage skill calls the next one when its stage closes, and no stage sets a maximum number of lines.
- `fsd donut discard <donut> --yes` removes a donut of the bench; without `--yes` it only says what it would remove.
- `fsd donut migrate` moves the donuts of the old layout to the new one, without overwriting a file.

### Fixed

- `fsd-fry` reads the Flavor items its task closes, the inputs, the messages, the must-nevers and the decisions of the Rise before it builds, and not only the Prep item, so a departure from the Flavor is seen and marked in the code.
- The Kitchen files are opened by name, in their order (`rules.md`, `settings.md`, `context.md`, `decisions.md`), and not through a glob that returns them alphabetically.
- `fsd check takeout <donut>` runs the closing gate, as the spec and the `fsd-taste` skill say; the rename had left it registered as `fsd check done`.
- The skills no longer cite "SPEC 4.5", a section of a document the user does not have, and the Fry template calls a `fry-NN-<slug>.yaml` a task, not a donut.
- The fingerprint of an installed skill leaves out `evals/` and `README.md`, as the copy does, so an upgrade no longer takes an untouched copy for one the user changed.
- A check of a donut already delivered says so and exits 0, instead of sending you to `fsd donut new`.
- The skills hold under pressure: `fsd-fry` no longer skips, deletes or loosens a test so a commit goes through, and closes its task; `fsd-prep` keeps the proofs when asked for a quick list; `fsd-taste` never passes a red proof; `fsd-coding` keeps a clean-up out of a fix.
- Every skill that changed has a new version, so `fsd update skill` brings it to who already has it.

### Changed

- `fsd check flavor` opens the source of each `doc` or `test` row of `## External behavior`: the evidence names a `path:line` of the project or a URL, the line must exist, and each key or value of the behavior in backticks must be on it. A fact copied wrong from its source now fails the gate.
- A run stops in Verify, instead of rebuilding the registry, when `installed.json` is not valid JSON or was written by a newer fsd, so no entry of other skills is lost.
- **BREAKING** The product names follow the bakery all the way: a delivery is a **donut** in `bakery/` (was a task in `nook/`), the Tray is the **Prep** (`prep.md`, was `plan.md`), the Step is the **Fry**, made of tasks `fry-NN-<slug>.yaml` (was `NN-<slug>.yaml`), and the closing gate is the **Takeout**. Commands: `fsd donut new|list|takeout|archive` (was `fsd task new|list|done|archive`), `fsd fry add|start|done|skip` (was `fsd task step …`), `fsd check prep|fry|takeout` (was `check tray|step|done`). Skills: `fsd-prep`, `fsd-fry`, `fsd-bakery-donuts` (were `fsd-tray`, `fsd-step`, `fsd-nook-tasks`). `fsd donut takeout` runs `fsd check takeout` first and moves the donut only when it passes. Each document keeps its bakery file name and opens with its technical name (`# Craving (PRD): <title>`, `# Fry (TASK)`). The `--json` of `fsd donut list` has `donuts[]` with `tasks` (was `tasks[]` with `steps`) and stays `"schema": 1`: it is the first schema of a new command, and a caller of `fsd task list` already breaks on the command name.
- **BREAKING** fsd no longer installs `fsd-ui-approval`, a generic front-end validator outside the work chain. ([#402](https://github.com/fred-ships-donuts/fsd/issues/402))
- The product skills follow one pattern: a single-line description, a purpose line, numbered Instructions with the expected result of each step, Examples and Troubleshooting. `CONTRIBUTING.md` describes it. ([#402](https://github.com/fred-ships-donuts/fsd/issues/402))
- `fsd-fry` checks the tests of each task before the commit: the count, the `SPEC_DEVIATION` marker, no shallow test, each test traced to and named after a Flavor item, and a list of anti-patterns; `fsd-coding` points to it. ([#418](https://github.com/fred-ships-donuts/fsd/issues/418))
- **BREAKING** Every document of a delivery lives in one folder, `bakery/<bench|rack|fridge>/<donut>/`: the status is in `donut.yaml`, the tasks in `fry/<NN>-<slug>.yaml`, and `bakery/kitchen/` keeps only the project files. `fsd donut new` is the first step and creates the donut in `planning`; approving the Prep starts it. The other commands refuse the old layout. Migration: run `fsd donut migrate`.
- **BREAKING** `fsd donut list --json` is `schema: 2`: `status` can also be `planning` or `declined`.
- **BREAKING** The Craving verdict `build` is now `bake`; a line already written with `build` is still read. A Craving declined with `not now` or `do not build` moves to `bakery/fridge/`.
- The Craving has no fixed number of lines. When a donut holds results that work apart, `fsd-craving` may suggest splitting it, once; the user decides.

## [1.0.0] - 2026-12-17

First public version (v1.0.0, [#12](https://github.com/fred-ships-donuts/fsd/issues/12)). What v1 ships, by feature:

### Added

- Interactive wizard (`fsd init`) to install, update and remove skills, with a progress bar, themes, a conflicts step and an execution screen. It exits with code 1 when a run fails. ([#1](https://github.com/fred-ships-donuts/fsd/pull/1), [#77](https://github.com/fred-ships-donuts/fsd/pull/77), [#76](https://github.com/fred-ships-donuts/fsd/issues/76))
- `fsd update` updates the CLI itself, and `fsd update skill [name]` updates the installed skills (all, or one). `fsd link skill [name]` links installed skills that have no link. `--force` replaces a skill of the same name that is in the way. Shortcuts: `-u`, `-s`, `-f`. ([#1](https://github.com/fred-ships-donuts/fsd/pull/1))
- Installs run with a journal, undo and recovery of runs that died halfway, so a failed install does not leave the machine half changed. ([#1](https://github.com/fred-ships-donuts/fsd/pull/1), [#44](https://github.com/fred-ships-donuts/fsd/pull/44), [#6](https://github.com/fred-ships-donuts/fsd/issues/6))
- `fsd task new`, `fsd task list` and `fsd task step add` create and list the tasks of `nook/` and add steps to them; `fsd task done` and `fsd task archive` move a task through `nook/bench`, `nook/rack` and `nook/fridge`. ([#27](https://github.com/fred-ships-donuts/fsd/pull/27), [#2](https://github.com/fred-ships-donuts/fsd/issues/2), [#57](https://github.com/fred-ships-donuts/fsd/pull/57), [#7](https://github.com/fred-ships-donuts/fsd/issues/7))
- `--json` on `fsd task new`, `fsd task list` and `fsd task step add`, for agents that read the output. ([#67](https://github.com/fred-ships-donuts/fsd/pull/67), [#18](https://github.com/fred-ships-donuts/fsd/issues/18))
- Baker definitions in `nook/bakers/` and Recipes in `nook/cookbook/` are read and validated, with an error that names the file and the field. ([#107](https://github.com/fred-ships-donuts/fsd/pull/107), [#99](https://github.com/fred-ships-donuts/fsd/issues/99), [#108](https://github.com/fred-ships-donuts/fsd/pull/108), [#103](https://github.com/fred-ships-donuts/fsd/issues/103))
- Skills catalog with one skill per document of the work chain (Craving, Rise, Flavor, Taste, Tray, Step), the UI-approval skill, and `fsd-nook-tasks`, which plans tasks and reads `nook/kitchen/`. ([#66](https://github.com/fred-ships-donuts/fsd/pull/66), [#52](https://github.com/fred-ships-donuts/fsd/issues/52), [#46](https://github.com/fred-ships-donuts/fsd/pull/46), [#9](https://github.com/fred-ships-donuts/fsd/issues/9), [#106](https://github.com/fred-ships-donuts/fsd/pull/106), [#97](https://github.com/fred-ships-donuts/fsd/issues/97))
- `fsd check taste <task>` proves each acceptance item of the Flavor with the proofs of the task's `plan.md` and writes `proofs.md`; `fsd check step` refuses a commit that deletes, skips or weakens a test. Unix only for now. ([#395](https://github.com/fred-ships-donuts/fsd/issues/395))
- `fsd-coding` skill: how the agent behaves while it writes code (ask before assuming, the least code, only what the Step names, a goal it can check); `fsd-step` follows it. ([#398](https://github.com/fred-ships-donuts/fsd/issues/398))
- Install adds `nook/` entries to the project `.gitignore`. ([#49](https://github.com/fred-ships-donuts/fsd/pull/49), [#8](https://github.com/fred-ships-donuts/fsd/issues/8))

### Changed

- **BREAKING** fsd is English only: the skills are one English folder each (`src/skills/<name>/`), the wizard has no Language step, and `installed.json` no longer records a language (an old `lang` is ignored). Baker and Recipe messages are in English only. ([#404](https://github.com/fred-ships-donuts/fsd/issues/404))
- fsd is proprietary: use requires a paid license from the author (`LICENSE`). It replaces the ISC license of `package.json` and the `UNLICENSED` of the skills. ([#401](https://github.com/fred-ships-donuts/fsd/issues/401))

### Fixed

- A lock file (`O_EXCL`) stops two `fsd task` commands or runs from writing the same project at once. ([#69](https://github.com/fred-ships-donuts/fsd/pull/69), [#19](https://github.com/fred-ships-donuts/fsd/issues/19))
- `fsd task done` and `fsd task archive` name the right action in their failure messages, and a failed save no longer marks the change as committed. ([#62](https://github.com/fred-ships-donuts/fsd/pull/62), [#31](https://github.com/fred-ships-donuts/fsd/issues/31), [#65](https://github.com/fred-ships-donuts/fsd/pull/65), [#59](https://github.com/fred-ships-donuts/fsd/issues/59))
- `fsd update skill` and `fsd uninstall` only touch the skill's own folder: a path in `installed.json` that points elsewhere (with `..` or through a symbolic link) is refused instead of written or deleted.

[Unreleased]: https://github.com/fred-ships-donuts/fsd/compare/v1.0.0...develop
[1.0.0]: https://github.com/fred-ships-donuts/fsd/releases/tag/v1.0.0
