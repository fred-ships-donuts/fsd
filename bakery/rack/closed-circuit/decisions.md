## AD-001 The record of a stage

- Date: 2026-12-26
- Decision: `stages` in `donut.yaml` and `closedWith` in a task: `skill`, `version`, `session`, `at`, and `sha` for the Taste: new keys, which an older `fsd` keeps and ignores
- Why: donuts in progress carry it between versions
- Donut: closed-circuit/rise.md#landing

## AD-002 The command fsd called

- Date: 2026-12-26
- Decision: The command `fsd called <skill> --from <folder>` and its exit 0 in every case: a public command, documented; the name does not change
- Why: installed skills call it, and may be older or newer than the CLI
- Donut: closed-circuit/rise.md#landing
- Project: AD-012

## AD-003 fsd approve has no words and takes the Rise

- Date: 2026-12-26
- Decision: `fsd approve` without `--user`, and with `rise`: breaking change in the changelog; lines written before are still read
- Why: scripts and skills that pass `--user` stop working
- Donut: closed-circuit/rise.md#landing

## AD-004 The folder before

- Date: 2026-12-26
- Decision: The folders `before/`, `before-2/` inside a donut: written by `fsd donut redo`, never changed by any command
- Why: it is the only copy of the old records
- Donut: closed-circuit/rise.md#landing

## AD-005 Closing a stage needs a Claude Code session

- Date: 2026-12-26
- Decision: Closing a stage needs a Claude Code session: the refusal says to open Claude Code
- Why: every later stage counts on it
- Donut: closed-circuit/rise.md#landing
- Project: AD-013

## AD-006 The takeout needs --yes

- Date: 2026-12-26
- Decision: `fsd donut takeout <donut>` ends a donut only with `--yes`; without it, it checks, moves nothing and exits 1
- Why: scripts and installed skills that call it without the option stop ending donuts
- Donut: closed-circuit/rise.md#landing

## AD-007 One way into a donut and 8 skills

- Date: 2026-12-26
- Decision: `fsd-expediter` is the one way into a donut; `fsd-bakery-donuts` leaves, and `fsd-prep` reads the Kitchen
- Why: who installed it has to remove it
- Donut: closed-circuit/rise.md#landing
- Project: AD-015

## AD-008 Nothing records the call of a skill

- Date: 2026-12-26
- Decision: `fsd called`, `stages`, `closedWith` and `fsd donut redo` leave; old keys are ignored
- Why: later work must not count on a record
- Donut: closed-circuit/rise.md#landing
- Replaces: AD-001, AD-002, AD-004, AD-005
- Project: AD-014

## AD-009 The Taste cites the Code of the proofs

- Date: 2026-12-26
- Decision: `taste.md` cites the `Code` of `proofs.md` under `## Checked`, and the gate refuses without it
- Why: the gate reads it from now on
- Donut: closed-circuit/rise.md#landing

## AD-010 The evals follow the standard of Anthropic

- Date: 2026-12-26
- Decision: `skill-creator` creates the evals and measures the triggers, `claude plugin eval` runs the cases with its defaults; `src/evals/` stays
- Why: later donuts write and read evals this way
- Donut: closed-circuit/rise.md#landing
- Project: AD-016

## AD-011 The triggers run one session at a time, and the listing does not shape a skill

- Date: 2026-12-27
- Decision: the description optimization of A28 runs with `--num-workers 1`, the one departure from the defaults of `skill-creator`; the skill listing keeps its default limit, and no description is shortened because Claude Code cuts it there
- Why: with 10 sessions together each one listed 10 copies of `fsd-expediter`, and the script counts only its own; the skills are written for what they have to say, not for the limit of one environment
- Donut: closed-circuit/flavor.md#a28-the-expediter-opens-when-it-should-and-only-then
