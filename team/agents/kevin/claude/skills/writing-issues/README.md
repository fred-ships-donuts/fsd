# writing-issues — fsd issues sized for the document chain

Writes issues whose documentation scales with the size, with acceptance anyone can run, the right labels and milestone, and no duplicate.

> The source of truth for behavior is [`SKILL.md`](SKILL.md); the test cases that check it are in [`evals/`](evals/), one folder per case.

## What characterizes this skill

| | |
|---|---|
| **Who and when** | **Kevin**, when a request becomes work |
| **Input** | the request, the spec, the open issues |
| **Output** | the issue, created by `fsd-issue new` (in the new session it waits with `aguardando-autor` until the author admits it) |

## Files

- [`SKILL.md`](SKILL.md) — the behavior
- [`references/definition-of-done.md`](references/definition-of-done.md) — read when needed
- [`assets/issue.md`](assets/issue.md) — the shape of what this skill produces
- [`evals/`](evals/) — 2 test cases (`prompt.md`, `case.yaml`, `graders/`), including what it must NOT do
