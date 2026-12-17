---
name: running-dev-workflow
description: Takes the card of the turn from Ready for Development (or Changes Requested) to a PR in review, in the native team session. Starts the worktree, implements within the architect handoff, opens or updates the PR with the delivery JSON, and ends the turn. Use when the task card says entrega-codigo or correcao.
---

# From the card to the PR (GitHub text in English)

The card of the turn says which issue and which kind: `entrega-codigo` (new work) or `correcao` (changes requested). One card at a time; the supervisor already sends corrections first.

## Before any work: read (mandatory)

Right after `fsd-dev start` (step 1), before any code, read what already decided the work. A decision on record wins over the handoff and over your own judgment; skipping this is how a PR comes back.

1. What `fsd-dev start` prints (`fsd-issue show`): the issue, the handoff and every `Decision (PM, …)` and `Decision (author, …)`. It prints only the first line of each decision: when one touches the work, read it whole with `gh issue view <n> --comments`.
2. The spec the issue and the handoff cite, in `docs/spec/<area>/` (`docs/spec/MAP.md` resolves "SPEC x.y").
3. `docs/DECISIONS.md` and `docs/ARCHITECTURE.md` for the area you touch.
4. The team rules in `CONTRIBUTING.md` and the planning documents the issue cites (`docs/process/<topic>/PRD.md`, `SPEC.md`, `TASK.md`, `TEST.md`).

The handoff contradicts a decision or the spec, or a decision leaves a gap: `fsd-duvida tecnica` (Mel) or `fsd-duvida fluxo` (Kevin) before coding that part.

## Which skill, when

These skills are not loaded with this one. When the situation comes up, open the matching skill with the Skill tool **before** the next command, even mid-step and even if you think you know it. Opening the wrong one costs little; skipping the right one is how a PR comes back.

| When | Open first |
|---|---|
| Code under `src/cli`, including running the built fsd for real (its section "Check it for real", not the built-in `run`) | `coding-cli` |
| Code or config under `team/` | `coding-team-tools` |
| Anything under `src/skills` | `writing-product-skills` |
| A command, flag, output, error message or exit code is added, changed or deprecated | `designing-clis` |
| The code reads, writes, moves or locks files, follows links, or handles line endings and BOM | `handling-files-safely` |
| Writing tests, or deciding whether a change needs one | `writing-unit-tests` |
| A test fails, an error you do not understand, or a review reports a defect: before changing code | `debugging-root-causes` |
| Before `fsd-pr open` and before replying to a review | `self-reviewing-changes` |

## Steps

1. `fsd-dev start <n>` (a fix: `--fix`): card → Developing; the worktree lives in `~/wt/`, from develop, and it shows the issue with the handoff. A gap in the handoff? `fsd-duvida tecnica "<question>" --ref #<n>` (it goes to Mel) and keep working on what does not depend on it; with nothing left, end the turn: her answer comes back as a new turn.
2. Work only inside that worktree. Implement only the scope, with the skills of the table open (the area first, then the topic: a flag, a file, a test). `npm run build` with no errors, `npm test` green. Up to 4 subagents for independent parts, each with a narrow brief; check everything they deliver before it goes into a commit.
3. Check every numbered acceptance item by hand, running the real fsd (`coding-cli`, "Check it for real"). A failure here goes to `debugging-root-causes` before any fix. Commit, one commit per context.
4. Before opening the PR, run the skill `self-reviewing-changes`.
5. Write the delivery: `fsd-entrega modelo entrega-codigo > /tmp/e.json`, then fill it (each acceptance item with the commit and the test that cover it, the Definition of Done all `true`; a branch that changes `src/cli/wizard/` or `src/cli/ui/` also fills `wizard`, as `coding-cli` says).
6. `fsd-pr open "<type>: <title>" -C <worktree> --entrega /tmp/e.json --verified - <<'X'` + what you ran and what it printed + `X` (a deviation from the SPEC: `--dev "<text>"`). It pushes, opens the PR, saves the delivery, moves the card and tells the reviewers.
7. Changes requested (card `correcao`): `fsd-review read <n>` shows what was asked. Fix every point, run `self-reviewing-changes` again, update the delivery, then `fsd-pr open -C <worktree> --reply - --entrega /tmp/e.json <<'X'` + the answer to each point with the commit that resolves it + `X`.
8. Only on a conflict (never just to bring the branch up to date): `fsd-dev sync -C <worktree>` and `fsd-pr open -C <worktree> --reply - --entrega /tmp/e.json` explaining it.
9. End the turn. The merge is the supervisor's, with the CI and the approvals. The next task comes as a new turn.

A denied command is not a reason to ask the author: push goes through `fsd-pr open`, reviews are Mel's and Bob's, merges are the supervisor's.

<!-- skill-files -->
## Files of this skill

- [`references/definition-of-done.md`](references/definition-of-done.md)
- [`assets/entrega-codigo.json`](assets/entrega-codigo.json)
- [`assets/pr-body.md`](assets/pr-body.md)
