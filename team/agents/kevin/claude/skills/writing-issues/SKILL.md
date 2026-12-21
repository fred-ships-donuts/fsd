---
name: writing-issues
description: "Writes and maintains fsd issues and records the team's product decisions on them. Covers the issue body by size, labels and milestone, fsd-issue new and fsd-issue decide. Use when creating an issue (also for a bug found outside the issue at hand), editing one, or recording a decision: recording a decision always comes here."
---

# fsd issues (in English)

The documentation scales with the size. **S** (a small change, one or few files): only `## What` and `## Acceptance`, and the issue goes straight to Ready for Development, with no handoff. **M** and **L**: the full body below; M gets a short handoff and L a full one. Too big for one session? Split it first (skill `slicing-work`).

Body of an M or L task, in a file or on standard input:

```
## What
<one or two sentences>

## Why
<the problem it solves, with a link to the spec in docs/spec/ (SPEC §x)>

## Acceptance
1. <reproducible step>  →  <what must appear>

## References
- docs/spec/<area>/ (SPEC §x) · related issues
```

- Create: `fsd-issue new "<type>: <title>" --area <a> --size S|M|L --milestone "<phase>" <file|->`. It checks the sections and refuses a probable duplicate (`--force` if it is not one). The new issue gets the label `awaiting-author` and stays off the board until the author admits it (`fsd-admit` puts it in the Backlog); from there it moves like any card.
- Never ask the author. Decide: `fsd-issue decide <n> "<decision>"` (the decision and the why; it removes the `decision` label). If the decision changes the acceptance, rewrite the affected items in the same moment.
- The acceptance must be runnable by someone who did not read the conversation, one item per numbered line (skill `writing-acceptance-criteria`).
- Labels: `area:cli|nook|process|release|ui`, `size:S|M|L`, `decision`, `bug`. Milestone = the phase.

<!-- skill-files -->
## Files of this skill

- [`references/definition-of-done.md`](references/definition-of-done.md)
- [`assets/issue.md`](assets/issue.md)
