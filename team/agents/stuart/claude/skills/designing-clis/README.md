# designing-clis — command-line interfaces people and programs can rely on

stdout versus stderr, consistent exit codes, stable --json, actionable errors, flags and help, safe defaults and confirmations, idempotent commands, TTY/pipe/NO_COLOR/CI, and deprecation without breaking users.

> The source of truth for behavior is [`SKILL.md`](SKILL.md); the test cases that check it are in [`evals/`](evals/), one folder per case.

## What characterizes this skill

| | |
|---|---|
| **Who and when** | whoever adds or changes a command, flag, message or output |

## Files

- [`SKILL.md`](SKILL.md) — the behavior
- [`references/checklist.md`](references/checklist.md) — read when needed
- [`evals/`](evals/) — 2 test cases (`prompt.md`, `case.yaml`, `graders/`), including what it must NOT do
