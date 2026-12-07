# prioritizing-work — ordering the queues with a reason

Cost of delay, unblocking stalled agents and chains first, risk early, fixes before features, size as a tiebreaker, every Ready queue stocked with independent work, and the reason written down.

> The source of truth for behavior is [`SKILL.md`](SKILL.md); the test cases that check it are in [`evals/`](evals/), one folder per case.

## What characterizes this skill

| | |
|---|---|
| **Who and when** | Kevin, when choosing what moves to a Ready column next |

## Files

- [`SKILL.md`](SKILL.md) — the behavior
- [`references/order.md`](references/order.md) — read when needed
- [`evals/`](evals/) — 2 test cases (`prompt.md`, `case.yaml`, `graders/`), including what it must NOT do
