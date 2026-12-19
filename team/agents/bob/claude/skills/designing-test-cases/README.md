# designing-test-cases — the cases that cover the most risk

Equivalence partitions, boundary values, state transitions including forbidden ones, decision tables, pairwise, a failing case for every step that can fail, each case traced to an acceptance item or a risk, ordered by risk.

> The source of truth for behavior is [`SKILL.md`](SKILL.md); the test cases that check it are in [`evals/`](evals/), one folder per case.

## What characterizes this skill

| | |
|---|---|
| **Who and when** | QA and developers, when an acceptance item is vague or has more combinations than can be run |

## Files

- [`SKILL.md`](SKILL.md) — the behavior
- [`references/techniques.md`](references/techniques.md) — read when needed
- [`evals/`](evals/) — 2 test cases (`prompt.md`, `case.yaml`, `graders/`), including what it must NOT do
