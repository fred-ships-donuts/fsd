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
