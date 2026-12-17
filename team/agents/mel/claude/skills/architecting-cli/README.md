# architecting-cli — the architect's map of the fsd CLI

Where each decision and spec lives, which files and outputs are contracts, the known risks per layer, and how much a handoff must say.

> The source of truth for behavior is [`SKILL.md`](SKILL.md); the test cases that check it are in [`evals/`](evals/), one folder per case.

## What characterizes this skill

| | |
|---|---|
| **Who and when** | **Mel**, while writing a handoff or reviewing a PR that touches `src/cli` |
| **Input** | `docs/ARCHITECTURE.md`, `docs/spec/`, `docs/DECISIONS.md`, `fsd-map` |
| **Output** | nothing on its own: it feeds `writing-handoffs` and `reviewing-prs` |

## Files

- [`SKILL.md`](SKILL.md) — the behavior
- [`references/contracts.md`](references/contracts.md) — read when needed
- [`evals/`](evals/) — 2 test cases (`prompt.md`, `case.yaml`, `graders/`), including what it must NOT do
