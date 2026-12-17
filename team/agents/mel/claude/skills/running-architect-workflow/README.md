# running-architect-workflow — Mel's turn, routed to the right skill

Every turn of Mel starts here: it says which skill the turn needs (handoff, review, decision or none), makes the reading of the decisions and the task documents mandatory before any work, and lists the narrow skill for each situation inside the task.

> The source of truth for behavior is [`SKILL.md`](SKILL.md); the test cases that check it are in [`evals/`](evals/), one folder per case.

## What characterizes this skill

| | |
|---|---|
| **Who and when** | **Mel**, at the start of every turn: a task card, a message or a technical question |
| **Input** | the card or the message; `fsd-issue show`, the spec, `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`, `CONTRIBUTING.md` |
| **Output** | the next skill opened (or the turn ended), never a handoff or a review by itself |
| **Refuses** | to start work before reading the decisions; to reply to a message that asks nothing |

## Files

- [`SKILL.md`](SKILL.md) — the behavior
- [`evals/`](evals/) — 3 test cases (`prompt.md`, `case.yaml`, `graders/`), including what it must NOT do
