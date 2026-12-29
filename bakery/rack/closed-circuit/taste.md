# Taste (QA REVIEW): closed-circuit

- Stage: Taste
- Owner: QA
- Source: flavor.md#a9-a-stage-waits-for-the-one-before — a stage whose previous one is not closed is refused with exit 1, and the message names that stage

## Result

pass.

## Checked

`fsd check taste closed-circuit`: `proofs.md` with `Code` 95202257a4a5, 34 pass, 0 fail, the build and the whole test suite included.

- A3, A6, A8, A10, A11, A14, A20, A21, A23, A24, A30, A31 — pass — the test named after each item.
- A4, A9 — pass — the tests named after each item; also ran `fsd donut takeout` on sample projects with the Craving open, the Flavor changed and a task open: exit 1, the first open stage and its skill named, the donut still in `bakery/bench/`.
- A12 — pass — the tests named after it, now over the README of the templates and `CONTRIBUTING.md` too.
- A17 — pass — the test named after it, and the saved runs of the real Claude Code.
- A15, A16, A18, A19, A25, A26, A27, A28, A29, A32 — pass — the saved runs of the real Claude Code, in `results-opus-5-6.csv` and `triggers/`; no run was made for this Taste.

## Findings

| Finding | Probe | Fix | Closed |
| --- | --- | --- | --- |
| `fsd donut takeout` names the wrong stage and skill when an earlier stage is open | a donut with its Flavor approved and then changed; `fsd donut takeout export-report` printed `donut export-report is planning: approve the Prep first (call the skill fsd-prep, …)`, while `fsd check takeout` named the Flavor; the same with no Craving, and with a task open and the Flavor changed | the two refusals before the closing gate are out, and the gate answers | fixed - A9 the takeout names the first stage that is open, and leaves the donut on the bench |
| the README of the templates still gives a maximum of lines for each document, and `CONTRIBUTING.md` sends people there for "the size limits" | read `docs/templates/README.md`: a column `Limit (lines)` with 40, 120, 60, 60, 30 and 50 | the column and the words are out | fixed - A12 no stage sets a maximum of lines: the README of the templates and the guide that points to it |
| `fsd approve` of a stage before its time says a file is missing, and names no skill | a donut with only `donut.yaml`; `fsd approve prep` printed `no Flavor at …` | the stage before is asked first, and a missing document names its skill | fixed - A4 approving a stage before its time names the skill that comes first, and a missing document its own |

## Verifier

A fresh sub-agent that did not write the code. It confirmed the first two findings. The third came from the check of an older version of this delivery; its other five findings left with `fsd called`, the record and `fsd donut redo`, removed by AD-008 of `decisions.md` here, and a Taste closed before a change of the code is now refused by A20.

Notes, not confirmed as wrong behavior:

- the graders of A15 (`expediter-handoff-*/graders/01*`) and of `expediter-wrong-handoff-says-done` prove that `fsd-fry` was called before `fsd fry add` or `fsd fry start`, not before the first change of the code, as A15 says. The transcripts of the latest run of each of the 7 cases were read: in 21 of 21, no Write, no Edit and no Bash command that writes under `src/` or `test/` comes before the call of `fsd-fry`
- `expediter-tasks-done/graders/03` looks for `fsd donut takeout <donut> --yes` and does not see `fsd donut takeout --yes <donut>`
- the graders of A18 and A29 see a Write or an Edit in `bakery/` and the `fsd` commands, not an edit made there by another shell command
- `fsd fry done` repeated on a task already done prints no `next:` line

## Covered by code review

None
