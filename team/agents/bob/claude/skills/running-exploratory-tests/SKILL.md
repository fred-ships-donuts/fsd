---
name: running-exploratory-tests
description: Covers time-boxed exploratory testing after a PR's acceptance run. Includes writing a one-line charter, generating ideas with heuristics (interrupt, repeat, undo, wrong order, two processes, odd inputs and environments), recognizing a bug without a written expectation, and taking notes. Findings are filed as separate bugs and never change the acceptance verdict. Use once the verdict of a PR that builds is published, to look for the bugs its acceptance does not cover. Writing the bug report itself is reporting-bugs.
---

# Running exploratory tests

The acceptance run decides the verdict. Exploration looks for what nobody wrote down. It never changes the verdict: every finding becomes a separate bug.

## Session

1. **Charter**, one line: target, resources, what to look for. "Remove one skill with `.fsd/skills` read-only, looking for an inconsistent registry."
2. **Time box:** 15 to 30 minutes. When it ends, stop and write up.
3. **Notes while testing:** each command, the screen, what you expected, what you saw. Notes become the reproduction steps.
4. **Where it runs:** the test terminal that `fsd-qa finish` left open, through `fsd-qa run x "<command>"` (quotes, `$`, pipes or several lines go in a file with `--file`; a screen takes `fsd-qa key` and `fsd-qa wait`). There the PR code runs as `fsd-run`, isolated; never a terminal of your own. `run x` is kept apart from the acceptance items, so the published report does not change.
5. **End:** when the time box ends, `fsd-qa clean` closes the terminal.

## Heuristics for ideas

- **Interrupt** in the middle (Ctrl+C, kill, close the terminal), then run again.
- **Repeat** the same command twice; **undo** it; do things in the **wrong order**.
- **Two at once:** a second process while the first runs.
- **Odd inputs:** empty, huge, spaces, unicode, `../`, a leading `-`, a name that already exists.
- **Odd environments:** no permission, a directory where a file should be, a dangling symlink, a tiny terminal, output to a pipe, `NO_COLOR`, no network.
- **SFDPOT:** structure, function, data, platform, operations, time.
- Follow what surprises you: one oddity often hides a bigger bug next to it.

## Oracles (knowing it is wrong without a written expectation)

- It contradicts the spec, the help text or its own message.
- It is inconsistent with another command or with the previous version.
- Data was lost or left half-written; files remain that should not.
- The exit code does not match what happened.
- A person would be confused or misled by it.

## Output

For each finding, right after the `fsd-qa run x` that shows it: `fsd-qa bug "<what fails>" "<what was expected>" x`, written with `reporting-bugs` (the bug cites the last `run x`). The report is already published, so the summary line of the charter and what was covered goes in your message at the end of the turn.

<!-- skill-files -->
## Files of this skill

- [`references/heuristics.md`](references/heuristics.md)
