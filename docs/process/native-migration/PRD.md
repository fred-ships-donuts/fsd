# PRD: full migration of the team to native

- **Branch:** `feature/native-migration`, a single delivery, published up to `develop`.
- **Base:** `develop` at `1d75b26`, with the branches of PRs #309 and #312 already in.
- **Source:** the author's decisions of 2026-11-25 and the parity study of the same date (20 losses, L1 to L20, and 6 contradictions, C1 to C6).
- **Documents:** [SPEC](SPEC.md) · [TASK](TASK.md) · [TEST](TEST.md) · [deprecated-commands](deprecated-commands.md).

## Problem

The team left tmux (one session per pane, a watcher and waits in `Monitor`) for `--bg` sessions woken up by a supervisor that spends no tokens. The new base works, but the migration carried over only part of what existed: nobody watches the team, cards stall without notice, commands fail silently between roles and the author lost visibility and control.

## Goal

Every command the team used in tmux works in native, with the same purpose. What no longer makes sense is documented in `deprecated-commands.md`, and its code is removed. tmux no longer exists in the team (the `fsd-qa` test terminal belongs to the product and stays).

## Requirements

| # | Requirement | Covers |
|---|---|---|
| R1 | Every command in the SPEC inventory has a destination: **works**, **changed form** or **deprecated**. None is left without a row | all |
| R2 | A stuck turn, a stalled card, a repeated failure and PAUSE are detected and notified without tokens | L2, L3, L4, L6 |
| R3 | The usage PAUSE turns on and off on its own; the manual PAUSE always belongs to the author | L5 |
| R4 | A supervisor notice wakes the recipient | "tellKevin" |
| R5 | An action that always fails does not take the other roles' turn | failures from #308 |
| R6 | A resolved `blocked`, a new `decision`, a conflict, a PR without a card and a reviewer's PR move on their own | L9 to L13 |
| R7 | A wait on a PR wakes whoever waits when the condition happens or stops being possible | #162 |
| R8 | Notices between roles arrive; no command tells you to use another one that is denied | L15, C1 to C4 |
| R9 | The author sees, talks to, stops (with handoff) and restarts each role with one command, from his machine | L16 to L19 |
| R10 | Merged worktrees and branches disappear on their own, without touching unpushed work | L1, L7 |
| R11 | Everyone's rules return to the text of the native session | L20 |
| R12 | No tmux-only piece remains in the repository | matrix, "DESCARTAR" |
| R13 | Test coverage of 95% or more in statements, lines, branches and functions, all four equal, measured over the whole project (`team/` and `src/` together), excluding the UI art and layout, with every executable file counted and no comment telling coverage to ignore a section | author's request (95%, statements, `src/`, global measurement and the ban: 2026-11-29; art and layout out of the measurement: 2026-11-30) |
| R14 | Integration tests simulate the agents working in the real supervisor, with the errors that can happen | author's request |
| R15 | Every error that shows up during the implementation becomes a test, listed in [TEST](TEST.md#4-erros-da-implementação-r15) | author's request |

## Out of scope

- Product (block 7 of the study), npm, Windows and who does the release.
- Restarting the team: the container's `fsd-dispatch` stays stopped until the author says so.
- Evals with a real model and the 24 cases, postponed by the author.

## Done when

1. Each row of the SPEC inventory has a test that proves its destination.
2. `npm test`, `npm run test:coverage`, `npm run check:paths` and `shellcheck` pass.
3. Out of "Done when" (author, 2026-12-07): coverage went to the backlog (#316, #317, #318).
4. No role navigates the terminal key by key, because that spends tokens: `fsd-qa key` stays in the code, but disabled. Bob and Stuart check the wizard by script (#320), and each one writes their own from the issue (with the PRD and the documents linked to it), without seeing the other's or receiving instructions from another agent. Bob's script is much more detailed and deeper than Stuart's: it covers every possibility, without repeating an equivalent case without an explicit reason (" " and "abacate" are different cases; "abacate" and "banana" are the same kind of input, so one is enough).
