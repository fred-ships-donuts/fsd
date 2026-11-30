# driving-terminal-apps — driving terminal programs through fsd-qa

The fsd-qa test terminal, named keys and literal text, reading the screen, waiting without a blind key or a sleep, exit codes of interactive programs, Ctrl+C, TTY versus pipe and evidence.

> The source of truth for behavior is [`SKILL.md`](SKILL.md); the scenarios that check it are in [`evals/evals.json`](evals/evals.json).

## What characterizes this skill

| | |
|---|---|
| **Who and when** | QA, when a verification needs a real terminal |

## Files

- [`SKILL.md`](SKILL.md) — the behavior
- [`references/fsd-qa-terminal.md`](references/fsd-qa-terminal.md) — read when needed
- [`evals/evals.json`](evals/evals.json) — 3 scenarios, including what it must NOT do
