# Rise (TECH REVIEW): skill-evals

- Stage: Rise
- Owner: Architect
- Size limit: 60 lines
- Source: flavor.md#acceptance — 12 items: a plugin with 45 scenarios, records per model and cost, sober versions and the known misbehaviors gone

## Feasible

Yes with changes: `claude plugin eval` picks model, repetition and cost, and a pilot of 7 runs (US$ 0.73) created a donut inside its sandbox, but only with three conditions `skill-evals run` sets: `fsd`, its `node_modules` and `node` inside one folder of the `PATH` that is neither in the home nor in `/tmp`; `TMPDIR` on that same disk; and `env -i`, so nothing of the calling session leaks in. `team/bin/skill-frontmatter.test.mjs` and `donutFolder.test.ts` read `evals.json` today and move to the new cases.

## Risks

- A `regex` grader over the trace passes by itself: the text of the loaded skill holds `craving check: ok`. Graders look at files, at the last message or at the input of a tool call; a test refuses `regex` with `target: trace`.
- In the sandbox `git add -A` fails on masked dot-files (`.bashrc`, `.gitconfig`…): the shared world script lists them in `.git/info/exclude`.
- `cases[].aggregates.score` is a mean over graders, so one weak `llm` grader moves a skill: each case has at least one grader on a file or a command, and the judge is Sonnet 5.6 in both phases and on both models.
- A single run varies: a case that drops is run 3 times in both phases before it counts (Flavor, Assumptions). The `before` phase needs the skills as they were: it runs before any edit, and a rerun of it uses `git worktree` at the commit before the review.
- The session log repeats the `usage` of one reply in several lines, one per content block: `work` counts each `message.id` once, and reads the `subagents/` folder too.
- `costUsd` includes the judge: `add` splits it with `arms.with[].judgeCostUsd`, so no Sonnet cost hides in an Opus line.
- `CONTRIBUTING.md:61`, `AGENTS.md:27` and `docs/templates/` name the old format and the 40 lines: they change with it.
- An interrupted `claude plugin eval` may write no result file: `run` records the attempt before it starts and closes the line at the end, so a lost run stays as `partial` with cost `unknown`.
- Security: the world scripts run outside the sandbox, as the user: they are only the ones of this repository, take no input, and write only in the folder the run gives them; `run` checks the skill, the model and the phase against fixed lists before building the command, with no shell. The tools folder installs only the package made from this checkout and its locked dependencies. `run` always passes `--no-publish`, or the report could go to claude.ai.

## Must never

| # | Mechanism |
| --- | --- |
| N1 | `add` picks the results file from the model id of the run through a fixed map of two; no command sums across files, and a test feeds it two models |
| N2 | `run` writes the open line before starting and closes it whatever the exit code; every run passes `--output-dir` in `src/evals/results/` of the main checkout, a worktree included, and the pilot is copied there; `check` compares that folder with `costs-tests.csv` and lists open lines (`team/setup/skill-evals`) |
| N3 | `run` refuses when `CI` or `NODE_TEST_CONTEXT` is set, tested by calling it; a test looks for the command in the scripts of `package.json` and the `run:` lines of the workflows |
| N4 | the sandbox mounts the project read-only and hides the home; the world script refuses to run in a folder that is not empty, so it never builds inside a real project; the grants are exactly `Write Edit Bash`; `run` compares `git status` and the skills before and after and prints what changed; a test runs every world script and compares the project |

## Landing

| Decision | Why it is one-way | How it lands |
| --- | --- | --- |
| scenarios of the product skills live in `src/evals/<skill>/<case>/`, in the format of `claude plugin eval` (project) | tests, skills and authors read it | the 18 old ones are rewritten there; `evals.json` leaves |
| `src/` is the plugin `fsd` (`src/.claude-plugin/plugin.json`), only for evals, outside the npm package | the name prefixes the skills in a run (`fsd:fsd-craving`) | one manifest, version of `package.json` |
| the columns of the four CSV files | the next donuts compare with them | a header line in each file; columns only added at the end |
| a skill version grows by one step per delivery (project) | the CLI upgrades by version | `check-skill-versions`, run in the `docs` job, which has the whole history, only for a PR into `develop` |

## Discarded alternatives

- Scenarios inside each skill (`src/skills/<skill>/evals/`): the plugin has one folder of scenarios, and a run cannot read it, templates included.
- `context.history_file` for the turn after the answer: a saved conversation carries paths and ids of another run; the state on disk plus the user's answer as the prompt tests the same step.
- Telemetry for the work cost: it needs a collector and misses what was already spent; the log has it.
- A comparison without the skills: it doubles the runs and answers another question.

## Cold read

| Finding | Evidence | Resolution |
| --- | --- | --- |
| the Opus cost would hold the Sonnet judge | docs, JSON result: `costUsd` includes judge calls | fixed - two columns, model and judge |
| `check` misses results outside its folder | `.fsd-pilot/evals/results/`, a worktree | fixed - one `--output-dir`, the pilot copied |
| the N3 test would fail on a comment and miss a spawn | `team/bin/skill-anatomy.test.mjs:2` | fixed - `run` refuses in CI and tests; the scan reads only commands |
| the report may be published | docs, HTML report | fixed - `--no-publish` always |
| no rule for the score of a rerun | flavor.md#outputs-and-messages | fixed - lines add up, means defined; Flavor approved again |
| `check-skill-versions` has no job, new-skill or major rule | `.github/workflows/regression.yml` | fixed - `docs` job, PR into `develop`, `Major-approved:`; Flavor approved again |
| N4 trusts the sandbox for `Write` and `Edit` | docs, Shell grants need a sandbox | fixed - exact grants, comparison before and after |
| contributor docs keep the old format and the 40 lines | `CONTRIBUTING.md:61`, `AGENTS.md:27`, `docs/templates/craving.md:5` | fixed - in Risks, and A12 covers `docs/templates/` |

## Open questions

None.
