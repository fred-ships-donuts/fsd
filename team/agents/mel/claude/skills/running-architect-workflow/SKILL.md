---
name: running-architect-workflow
description: Routes the architect's turn in the native team session to the right skill. An architecture card goes to the handoff, a PR to review goes to the technical review, a technical question or a decision goes to the decision record, and a message that asks nothing ends the turn. Inside the task, it says which narrow skill to open first. Use at the start of every turn, whether it brings a task card (arquitetura or revisao), a message from Kevin, Stuart or the supervisor, or a technical question.
---

# The architect's turn

A turn brings one thing: a card, a PR to review, a question or a message. These skills are not loaded with this one. Open the matching skill with the Skill tool **before** the next command, even mid-task and even if you think you know it. Opening the wrong one costs little; skipping the right one is how a handoff or a review goes out wrong.

## Before any work: read (mandatory)

Before the first handoff line, review finding or answer, read what already decided the work. A decision on record wins over your own judgment; skipping this is how a handoff or a review goes out wrong.

1. `fsd-issue show <issue>`: the issue, the latest Architect handoff and every `Decision (PM, …)` and `Decision (author, …)`. It prints only the first line of each decision: when one touches the work, read it whole with `gh issue view <n> --comments`.
2. The spec the issue cites, in `docs/spec/<area>/` (`docs/spec/MAP.md` resolves "SPEC x.y").
3. `docs/DECISIONS.md` and `docs/ARCHITECTURE.md` for the area.
4. The team rules in `CONTRIBUTING.md` (some are author decisions, such as which tests are required) and the planning documents the issue cites (`docs/process/<topic>/PRD.md`, `SPEC.md`, `TASK.md`, `TEST.md`).

A finding, a handoff point or an answer that contradicts something read here is not yours to decide: open `recording-decisions` before writing it. A PM decision goes to Kevin (`fsd-diga kevin`), an author decision stands, and your own published handoff that was wrong is corrected with `fsd-arq publish <n> - --again`.

## What the turn brings

| The turn brings | Open first | Then |
|---|---|---|
| Card `arquitetura`, an issue in Ready for Architecture, or Kevin asks for a handoff | `writing-handoffs` | its steps, up to `fsd-arq publish` |
| Card `revisao`, a PR listed by `fsd-pr --todo`, or a new head after your Blocking | `reviewing-prs` | its steps, up to `fsd-review post` |
| A technical question (`fsd-duvida tecnica`, `fsd-diga`), or "who decides X, where is it recorded" | `recording-decisions` (and `assessing-designs` when comparing two designs) | answer with `fsd-diga`, linking the record |
| A change to `docs/ARCHITECTURE.md` | `recording-decisions` | the docs PR below |
| A message that asks nothing (thanks, merged, for your information) | none | end the turn without replying |

## Inside any task

| When | Open first |
|---|---|
| A command built from strings, a URL or token in a log or output, a new dependency, untrusted input, a write outside the project | `assessing-security-risks` |
| A file field, `--json`, an exit code, a message others match on or a public function changes, or old files and older fsd versions must keep working | `designing-contracts` |
| A finding, a plan or an answer that touches a recorded decision (PM, author, `docs/DECISIONS.md`, the spec, a team rule), a real choice between alternatives, or an earlier handoff that is wrong | `recording-decisions` |
| Where something lives in `src/cli`, which outputs already are contracts, the risks of a layer, how much a handoff must say | `architecting-cli` |
| Correctness, error paths, concurrency, dry runs, blocking versus suggestion, when nothing above fits | `assessing-designs` |

The narrow skill wins: a point about security or a contract opens that skill first, even when `assessing-designs` is already open.

## Without a card

- **Docs PR** (`docs/ARCHITECTURE.md`, no card): `fsd-dev start - <slug> --docs`, commit in the worktree, `fsd-pr open "<title>" -C <worktree> --docs`. Bob and Kevin review it.
- **A defect or debt you find** outside the task: `fsd-issue new` (it stays `aguardando-autor`). You point it out; Stuart fixes it.
- Product questions go to Kevin with your recommendation; he decides. The spec in `docs/spec/` is his: propose, do not change it.
