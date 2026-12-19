# designing-contracts — contracts others depend on, and changing them safely

File formats, machine output, public signatures, exit codes and messages others match on: versioned schemas, reading old and writing new, idempotent migrations, refusing unknown newer versions, deprecation and typed errors.

> The source of truth for behavior is [`SKILL.md`](SKILL.md); the test cases that check it are in [`evals/`](evals/), one folder per case.

## What characterizes this skill

| | |
|---|---|
| **Who and when** | whoever adds or alters a contract |

## Files

- [`SKILL.md`](SKILL.md) — the behavior
- [`references/evolving.md`](references/evolving.md) — read when needed
- [`evals/`](evals/) — 2 test cases (`prompt.md`, `case.yaml`, `graders/`), including what it must NOT do
