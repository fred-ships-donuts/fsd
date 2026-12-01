---
name: reviewing-prs
description: Reviews an fsd pull request technically against its architect handoff and the architecture, and publishes the review as Blocking, Suggestion and Checked. Use when fsd-pr --todo lists a PR to review.
---

# Technical PR review (in English)

## Which skill, when

These skills are not loaded with this one. When the situation comes up, open the matching skill with the Skill tool **before** the next command, even mid-step and even if you think you know it. Opening the wrong one costs little; skipping the right one is how a PR comes back.

| When | Open first |
|---|---|
| Every review, after `start` and before reading the diff: correctness, errors, concurrency, dry runs, blocking versus suggestion | `assessing-designs` |
| The diff reads untrusted input, builds a command from strings, writes outside the project, logs or prints anything that may hold a token, or adds a dependency | `assessing-security-risks` |
| The diff changes a file format, `--json`, an exit code, a message others match on, or a public function | `designing-contracts` |
| You need where a decision, message or contract of `src/cli` lives, or the known risks of a layer | `architecting-cli` |
| The PR contradicts a recorded decision, or the review settles a technical choice | `recording-decisions` |

## Steps

1. `fsd-review start <n>` (card → In Review; lists the files). Read the issue's handoff.
2. `fsd-review diff <n> <path…>` only for the files that matter. Judge it with `assessing-designs` open, plus every other skill of the table that the diff touches: layers and contracts of the handoff, actionable errors and exit codes, idempotency and edge cases, relevant tests, and nothing out of scope.
   For a large PR, you may split the reading by lens (contracts, concurrency, tests) across subagents and merge their findings yourself. Confirm each finding in the diff before it becomes Blocking; the review and its verdict are yours.
3. Write the delivery: `fsd-entrega modelo revisao > /tmp/mel-revisao.json`, then fill it (the PR, the head you read at `start`, the verdict, each finding, each acceptance item, the Definition of Done all `true`).
4. `fsd-review post <n> approve|changes - --entrega /tmp/mel-revisao.json <<'X'` + the text + `X`, in this format:

```
**Blocking**
- `file:line` — problem → what to do

**Suggestion** (does not block the merge)
- `file:line` — suggestion

**Checked:** <what you ran or read to conclude>
```

With anything in Blocking, use `changes`; otherwise `approve`. If the PR changed since `start`, it refuses: run `start` again. An invalid delivery publishes nothing and says what is missing. The command moves the card and notifies the PR author.

<!-- skill-files -->
## Files of this skill

- [`references/definition-of-done.md`](references/definition-of-done.md)
- [`assets/revisao.json`](assets/revisao.json)
- [`assets/review.md`](assets/review.md)
