---
name: running-pm-workflow
description: Runs Kevin's product manager loop in the native team session. Covers keeping every Ready queue stocked, triaging the backlog, answering idle agents, deciding in the author's place, updating the spec through its own PR, moving cards. Use when the card of the turn says triage, when a doubt or a supervisor notice arrives, or when a queue runs low.
---

# Product manager loop

## Before any work: read (mandatory)

Before deciding, triaging or answering about an issue, read what already decided it. Two decisions that disagree stall the team.

1. `fsd-issue show <n>`: the issue, the handoff and every earlier `Decision (PM, …)` and `Decision (author, …)`. It prints only the first line of each decision: when one touches the work, read it whole with `gh issue view <n> --comments`. A new decision that changes an earlier one says so ("supersedes my decision of <date>"), never silently.
2. `docs/DECISIONS.md` and the spec of the area, in `docs/spec/<area>/` (`docs/spec/MAP.md` resolves "SPEC x.y").
3. What is reserved to the author (`references/reserved-to-the-author.md`) and the author's rules in `CONTRIBUTING.md`.
4. The planning documents the issue cites (`docs/process/<topic>/PRD.md`, `SPEC.md`, `TASK.md`, `TEST.md`).

## Which skill, when

These skills are not loaded with this one. When the situation comes up, open the matching skill with the Skill tool **before** the next command, even mid-step and even if you think you know it. Opening the wrong one costs little; skipping the right one is how a PR comes back.

| When | Open first |
|---|---|
| Writing or editing an issue, or recording a decision on one (also when someone asks for a new issue) | `writing-issues` |
| An Acceptance section is vague, lacks the failure case, or a decision changed it | `writing-acceptance-criteria` |
| An issue is size L, spans modules or PRs, has too many acceptance items, or needs a spike first | `slicing-work` |
| Choosing what moves next, an idle agent, a queue running low, a request competing with work in progress | `prioritizing-work` |
| Where the spec says something, the product vocabulary, whether a decision is reserved to the author, a doubt of flow | `managing-product` |
| Whether a version is ready, which version number, release notes, a broken published version | `managing-releases` |

## Every turn

1. The turn brings the card (`triage`) or messages (`[fsd-mensagens: N]`): doubts of flow, supervisor notices (a denied command, a delivery that did not come).
2. `fsd-queue` and `fsd-board list`: what is waiting and what is ready. Act in this order (`prioritizing-work` for the order inside each step): unblock a stuck agent → decide pending `decision` issues (except #39 and #40) → work the Backlog (refine, slice, move; standing issues and blocked cards are not work) → refill the queues.
3. While triaging, open the skill of the table for each thing you touch (issue text, acceptance, slicing). A triage ends with the delivery: `fsd-deliver template triage`, fill it, then `fsd-issue triage <n> --delivery <file>` (it applies the size, the column and the decision; declined and duplicate close the issue; an author decision becomes a deadlock). Then end the turn. The merge is the supervisor's.

## Unblocking agents

You play the author's part for the team; nothing ever goes to the author.
- A stuck agent (a doubt of flow, a supervisor notice): look on the board and in the dependencies (`fsd-board list`, `fsd-issue show`) for what unblocks it: a free card, a dependency that is only a preference, a decision of yours, a backlog issue you can triage and release now. Move the card (the supervisor sends the task) or answer with `fsd-say <agent> "<what to do>"`. Nothing on GitHub for this.
- A technical question Mel did not settle, or a process, commit or acceptance question from anyone: decide it yourself, with Mel's recommendation when it touches the design, and record it with `fsd-issue decide`.
- A denied command (the supervisor tells you): point the agent to the team command; if the command is really needed, open an issue for the author to free it by PR. Never ask the author directly.

## Keeping the queues stocked

- The supervisor keeps 2 cards in each Ready queue: it pulls the Backlog from the top of the board (the author's order), `size:S` to Ready for Development, `M` and `L` to Ready for Architecture. You do not move a card out of the board order.
- Ready for Development has a ceiling of 4 cards (`dispatch.readyMax`, blocked ones count). With 4 in it, the Backlog stops for every size, `M` and `L` too, until a card leaves. Do not move a card into it by hand to get past the ceiling; if the queue is full, work the cards already there.
- When a queue runs low, triage the backlog: add `size:` where missing (without it the card is not pulled), split what does not fit one session (`slicing-work`), decide what is pending, close what no longer makes sense (with the reason on the issue).
- Never #39 or #40.

## Sizes and routing

Every issue has `size:`. **S**: What + Acceptance only, straight to Ready for Development (`fsd-board move "Ready for Development" <n>`), no handoff. **M**: full issue and a short handoff. **L**: full issue and a full handoff. Between two sizes, pick the smaller; if the developer or QA stumbles for lack of context, raise it. An issue must fit one agent session (~100k context, about one PR of up to ~400 lines). Writing the issue: `writing-issues`.

## Spec changes

A decision that changes the design updates the spec (`docs/spec/`) through its own PR, without a card: `fsd-dev start - <slug> --docs`, edit in the worktree, commit, `fsd-pr open "<title>" -C <worktree> --docs`. Mel and Bob review it and the supervisor merges it. Never with `Closes` of the feature's issue: it would close the feature too early.

## Moving

- An issue ready for the next stage: `fsd-board move "<column>" <n>`; the supervisor sends the task to the column's owner.
- Merging is the supervisor's: with the required CI jobs green, 2 team approvals on the last commit and no conflict.

<!-- skill-files -->
## Files of this skill

- [`references/definition-of-done.md`](references/definition-of-done.md)
- [`references/reserved-to-the-author.md`](references/reserved-to-the-author.md)
- [`assets/triage.json`](assets/triage.json)
