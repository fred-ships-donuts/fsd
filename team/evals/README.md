# Evals per role (F4.9)

Each behavior of a native team role (study §4.1) has at least one fixed scenario. The runner `team/bin/fsd-eval`:
1. sets up the situation in a test state: the card, the issue acceptance and the messages in the box;
2. starts the role session through `fsd-session`, with the task card;
3. collects the transcript, the delivery and the messages;
4. grades the result.

## Files

| File | What it is |
|---|---|
| `catalog.json` | The behaviors, per role (`common` applies to all), and the scenarios that cover each one. For the author's review |
| `<folder>/<id>.json` | A scenario: `setup` (task, issue, messages, prompt), `expect` (what must and what must not happen) and `play` |

## Fake GitHub

The runner sets up a GitHub in JSON (`team/setup/fake-gh`, through `FSD_GH`) with the scenario issue (`setup.issue`, with `labels`)
and the PRs (`setup.prs`), and the board in a JSON (`FSD_BOARD_FAKE`). This way the real commands run (`fsd-arch publish --delivery`,
`fsd-issue triage --delivery`, `fsd-qa prep`); writes are only printed (`FSD_DRY`). No eval touches GitHub, not even in `--real` mode.

## What the runner checks

- **Delivery:** the valid delivery of the expected kind for the card, saved by `fsd-deliver`; or none (`noDelivery`), when the right
  move was to ask first.
- **Commands:** the ones that had to show up (`commands.must`) and the ones that must not (`commands.mustNot`).
- **Tools:** the required ones (`tools.must`) and the limit for each one (`tools.max`), for example up to 4 subagents.
- **Skills:** the ones the Skill tool had to open (`skills.must`) and the ones it must not (`skills.mustNot`). With `setup.situation`,
  the prompt says where the task is (e.g. the report already published), in the `skill-triggers` format. The described state must be
  in the fake GitHub (`setup.prs`, with the review already published); the `fsd-qa` terminal does not exist in the scenario, so it
  measures the role's decision (which skill it opens, which command it avoids), not the running terminal.
- **Messages:** the ones sent through `fsd-say`/`fsd-ask` and to whom (`messages`).
- **Audit** (`fsd-audit`): the deviations found must be exactly those in `expect.audit`; by default, none.

## Modes

- **No tokens (default):** `stub-claude` runs the `play`, the golden script, and writes the transcript in the Claude Code format. This
  proves the runner and the scenarios, not the model. It runs in `npm test` (`team/bin/fsd-eval.test.mjs`), which also checks that a
  bad script fails with the reason.
- **`--real` (M, spends quota):** the role's real session, in the isolated E2 environment (`FSD_SESSION_VIA=sudo`). `play` is ignored.

CI never runs `--real` with the model: the run with the model is manual, in the container, when the author asks (author decision of
2026-11-30). In CI, the evals run only without tokens; `evals-needed` only warns, and K18 of `simulate-container` passes `--real` with
`stub-claude`.

## Score

`fsd-eval run [<role>|<file.json>…]` shows each scenario and the score per role, and exits 0 only if every role reaches
`catalog.json → minRatio` (80%, D13). `fsd-eval catalog` lists the behaviors and marks the ones that still have no scenario.

The judge behaviors are covered by the fixtures in `team/docs/judge-fixtures/`.

## Skill triggering (`skill-triggers`)

`fsd-eval` measures the role at work; `team/setup/skill-triggers` only measures whether each skill's **description** makes the model
open the right skill. A role's cases are in `skill-triggers.<role>.json` (the dot in the name keeps the file out of the `fsd-eval`
scenarios). Each case is a task card (`task` and `issue`, with `notes` for the requests of a fix) or a ready `prompt`; `loaded` names
the skills already open in the conversation, `situation` says where the task is, and `expect` lists the accepted skills (`[]`: none
should open). One short call per case shows all the role's skills at once, as in the container session, and the case counts by the
first action.

- `node team/setup/skill-triggers stuart --dry`: the prompts and the command, without calling the model (0 tokens). To review the cases.
- `node team/setup/skill-triggers stuart`: the report per case, the score per skill and the swaps (expected → opened). `--repeat N`
  repeats each case, `--only a,b` picks cases, `--json` gives machine output. The model and the effort are the role's in
  `team/agents.json`, because another model triggers skills differently; `--model` and `--effort` change them only on purpose.
- `--propose`: a new description only for the skills that missed, printed; a person is the one who changes `SKILL.md`.

The session has the default tools and the call stops at the first action, before running it: the opened skill or, when the agent acts
directly, `tool:<name>` (with the text of the `loaded` skills already in the prompt, as in the real conversation). With only the Skill
tool, the model gave up for not having Bash. It spends quota and runs by hand, never in CI; the final confirmation is
`fsd-eval run <role> --real` in the container.
