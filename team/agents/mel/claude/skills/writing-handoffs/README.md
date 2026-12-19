# writing-handoffs — the Architect handoff for a card

Prepares an issue for development: reads the issue, the spec and the code, and publishes the "Architect handoff" that tells the developer what to do, which files change, the contracts, the risks, what is out of scope and how Bob verifies it.

> The source of truth for behavior is [`SKILL.md`](SKILL.md); the test cases that check it are in [`evals/`](evals/), one folder per case.

## What characterizes this skill

| | |
|---|---|
| **Who and when** | **Mel**, with a card in Ready for Architecture |
| **Input** | the issue and its numbered acceptance, `docs/spec/`, the code of the area |
| **Output** | the handoff comment on the issue (with the **Plan:** first in the new session) and the `architecture` delivery |
| **Moves** | the card to Ready for Development (Stuart) |

## Files

- [`SKILL.md`](SKILL.md) — the behavior
- [`references/definition-of-done.md`](references/definition-of-done.md) — read when needed
- [`assets/architecture.json`](assets/architecture.json) — the shape of what this skill produces
- [`assets/handoff.md`](assets/handoff.md) — the shape of what this skill produces
- [`scripts/handoff-sections.mjs`](scripts/handoff-sections.mjs) — the exact part, with its test
- [`evals/`](evals/) — 3 test cases (`prompt.md`, `case.yaml`, `graders/`), including what it must NOT do
