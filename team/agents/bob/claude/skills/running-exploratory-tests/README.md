# running-exploratory-tests — time-boxed exploration after the acceptance passes

A one-line charter, ideas from heuristics, recognizing a bug without a written expectation, and notes that become reproducible reports; findings never change the acceptance.

> The source of truth for behavior is [`SKILL.md`](SKILL.md); the test cases that check it are in [`evals/`](evals/), one folder per case.

## What characterizes this skill

| | |
|---|---|
| **Who and when** | QA, after the acceptance items pass |

## Files

- [`SKILL.md`](SKILL.md) — the behavior
- [`references/heuristics.md`](references/heuristics.md) — read when needed
- [`evals/`](evals/) — 2 test cases (`prompt.md`, `case.yaml`, `graders/`), including what it must NOT do
