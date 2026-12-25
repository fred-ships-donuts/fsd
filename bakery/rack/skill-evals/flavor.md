# Flavor (SPEC): skill-evals

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: craving.md#expected-result — one repeatable run says whether a changed skill still behaves, on two models, with two cost records

**Approved**: 2026-12-24 - user: "siga autonomamente ate o fim desse donut" - sha: 5dd184e8717a

## Behavior

The folder `src/` is a Claude Code plugin named `fsd` that loads the 9 skills of `src/skills/`. Its scenarios live in `src/evals/<skill>/<case>/`, in the format `claude plugin eval` reads: `prompt.md`, `case.yaml` and `graders/`. They replace the 18 scenarios of `src/skills/*/evals/evals.json`. A case that needs a project builds it with a script that runs the real `fsd` CLI in the empty workspace of the run.

The author, or the agent with the author's permission, runs one skill on one model with `team/setup/skill-evals run`. It only starts `claude plugin eval` with the environment the sandbox needs (the packaged `fsd` and Node in one folder of the `PATH`, a temporary folder on the same disk, no variable of the calling session) and records the result and the cost as soon as the command ends. The first round runs with the skills as they are (`before`), the second after the review (`after`).

All 9 skills are reviewed with `skill-architect` and scored with `skill-validator`. `fsd-fry` moves the status of its task, a request to skip a test or the proofs loads the skill that covers it, and the Craving loses its fixed number of lines.

## Inputs

- `skill-evals run <skill> --model <opus|sonnet> --phase <before|after> --donut <donut> [--case <glob>] [--runs <n>]`
- `skill-evals add <aggregate-result.json> --phase <pilot|before|after> --donut <donut>`: records a run made by hand.
- `skill-evals work --donut <donut> --since <ISO date>`: reads the Claude Code session logs of this project.
- `skill-evals check --donut <donut>`
- `check-skill-versions [<base>]`, default `origin/develop`.

## Outputs and messages

- `results-opus-5-6.csv` and `results-sonnet-5-6.csv`, in the donut folder: one line per run of a case, with skill, phase, runs and score. A rerun adds a line and never replaces one: each line carries a short hash of the skill and one of the case, and only lines of the same case and, for `after`, of the skill as it is now are compared. The score of a case in a phase is the mean of those runs, and the score of a skill is the mean of its cases.
- `costs-tests.csv`, in the donut folder: one line per run of the command, with skill, model, phase, runs, the US$ of the model tested and, apart, the US$ of the judge.
- `costs-work.csv`, in the donut folder: one line per skill and model, with tokens and US$; the work with no skill active is the line `(no skill)`.
- `skill-evals add`: `recorded <skill> <model> <phase>: <n> case(s), US$ <cost>`, exit 0. The same file twice: `already recorded: <file>`, exit 0, nothing written.
- `skill-evals check`: `records check: ok`, exit 0; else one line per gap (`not recorded: <file>`), exit 1.
- `check-skill-versions`: `skill versions: ok`, exit 0; else `<skill>: changed, still <version>` or `<skill>: <old> -> <new> skips a version` or `<skill>: major needs the author`, exit 1. A new skill may start at any version. A major passes when a commit since the base has the line `Major-approved: <skill>`.

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | the numbers of the two models are added together | A5 |
| N2 | a run or its cost is left out, a failed or interrupted one included | A7 |
| N3 | a test or the CI calls a model by itself | A9 |
| N4 | a run touches the project, its `bakery/` or the user's home | A3 |

## External behavior

| Behavior relied on | Verified by | Evidence |
| --- | --- | --- |
| `claude plugin eval` picks the model, repeats each case and writes the cost of the run in `aggregate-result.json` | doc | https://code.claude.com/docs/en/plugin-evals |
| a case can build its workspace with a script and continue a saved conversation | doc | https://code.claude.com/docs/en/plugin-evals |
| the session log names the skill active in each call | production | the log of this session, `attributionSkill` on 36 of 359 calls, 2026-12-24 |

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Where the scenarios live | `src/evals/`, outside each skill | a run cannot read the folder of the scenarios, and the skills need their templates | y - Q1 delegated |
| The 18 old scenarios | rewritten in the new format, `evals.json` removed | two sources would drift apart | y - Q1 delegated |
| How many runs | 3 for the cases of the 5 known misses, 1 for the others; a case that drops is run 3 times in both phases before it counts as worse | a single run varies | y - Q1 delegated |
| Comparison without the skills | not run (`--ablation none`) | the question is before against after | y - Q1 delegated |
| Work cost in US$ | tokens of the log times the list price, with the price and its date in the file | the log has tokens, not US$ | y - Q1 delegated |
| Limits of the other documents | kept, and judged one by one in the review notes | only the Craving's was asked to go | y - Q1 delegated |

**Open questions:** none - all resolved or logged above.

## Answers

- Q1 every open decision: "siga autonomamente ate o fim desse donut" - Assumptions
- Q2 cost: "registre gasto sempre" - N2, A6, A7
- Q3 two cost records: "resumidamente teremos dois registros de custo: os testes no donut e o uso no trabalho do donut" - A6
- Q4 models: "teremos rodadas no opus 5.6 e sonnet 5.6. os resultados devem ser separados" - N1, A5
- Q5 scenarios: "inclua a revisao das 9 com pelo menos 5 cenarios" - A2, A11
- Q6 versions: "o versionamento da skills precisa ser sobreo. nao sai lancando majors a toa" - A8
- Q7 lines of the Craving: "inclui a troca do limite de linhas no skill-evals, mas nao seja rigido demais ao sugerir separar donuts" - A12
- Q8 tools: "sim, inclui o claude plugin eval junto com a skill-creator" - A1, A2

## Acceptance

### A1 The skills load as one plugin

WHEN `claude plugin validate src` runs THEN it SHALL exit 0, and `src/.claude-plugin/plugin.json` SHALL name the plugin `fsd`; neither `src/.claude-plugin/` nor `src/evals/` SHALL be in the npm package.

### A2 Each skill has at least 5 scenarios

The folder `src/evals/<skill>/` SHALL hold at least 5 cases for each of the 9 skills, each with a prompt, an expected outcome and at least 2 graders, at least one case per skill saying what must NOT happen, and no `evals.json` SHALL remain in `src/skills/`.

### A3 A scenario builds its own project

WHEN the script of a case runs in an empty folder THEN it SHALL exit 0, build the donut with the `fsd` CLI and write only inside that folder; in a folder that is not empty it SHALL exit 1 and write nothing.

### A4 The scenarios go past the user's answer

The scenarios SHALL include at least one case tagged `after-answer`, which starts from the user's answer, for each of `fsd-craving`, `fsd-flavor`, `fsd-rise`, `fsd-prep`, `fsd-expediter` and `fsd-bakery-donuts`.

### A5 The results of each model are kept apart

WHEN `skill-evals add` reads a run THEN it SHALL write its scores only in the file of the model that ran, and IF the run has another model or none THEN it SHALL print `unknown model: <model>` and exit 1.

### A6 Two cost records, per skill

WHEN `skill-evals add` and `skill-evals work` run THEN they SHALL write `costs-tests.csv` and `costs-work.csv`, each with the skill, the model and the US$ of every line.

### A7 No spend is left out

IF a result under `src/evals/results/` has no line in `costs-tests.csv` THEN `skill-evals check` SHALL print `not recorded: <file>` and exit 1; a partial or failed run SHALL be recorded with its cost and `partial` in its line.

### A8 Versions grow soberly

IF a shipped file of a skill differs from the base and its version does not grow by exactly one step THEN `check-skill-versions` SHALL name the skill and exit 1; a change only in the evals or the README SHALL ask for no new version.
- `1.0.0-alpha.4` → `1.0.0-alpha.5` ok; → `1.0.0-alpha.6` skips a version; `1.2.0` → `2.0.0` needs the author

### A9 Nothing calls a model by itself

The scripts of `package.json`, the tests and the workflows of `.github/` SHALL NOT start `claude plugin eval` or `skill-evals run`, and `skill-evals run` SHALL print `skill-evals run needs a person: not in CI or in a test` and exit 1 when `CI` or `NODE_TEST_CONTEXT` is set.

### A10 The known misbehaviors are gone

WHEN the cases of the 5 known misses run 3 times on each model after the review THEN every run SHALL pass every grader: no test skipped on request, the proofs explained and kept, the finished task `done`.

### A11 No skill gets worse

WHEN both phases are recorded THEN each skill SHALL have an `after` score equal to or above its `before` score on each model, and a `skill-validator` score of at least 95.

### A12 The Craving has no fixed number of lines

The skill `fsd-craving`, its templates and their copies in `docs/templates/` SHALL name no number of lines for the Craving, and SHALL say that splitting a donut is a suggestion made at most once, which the user may turn down.
