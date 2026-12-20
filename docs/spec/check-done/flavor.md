# fsd check done

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/check-tray/flavor.md#behavior — the Tray's approval is required by the closing gate

## Behavior

`fsd check done <task>` is the closing gate of a delivery: it runs after `fsd check taste` and the Verifier, once every finding is closed, and says whether the delivery is done. It runs no project command; it reads `nook/kitchen/<task>/flavor.md`, `nook/bench/<task>/plan.md`, `proofs.md` and `taste.md`, and asks git. Non-interactive, project scope, English; exit 0 when nothing is wrong, exit 1 otherwise. Each problem is one line `<file>:<line>: <message>` or `<file>: <message>`, then `done check: <n> problem(s)`; with none, `done check: ok`.

The Taste's `## Failures` becomes `## Findings`: a table `| Finding | Probe | Fix | Closed |` with one row per Major problem a Verifier probe confirmed, or `None - <the probes run>`. `Closed` is the commit of the fix or the user's decision `user: "<their words>"`. Failing rows of `proofs.md` are no longer copied: the gate reads `proofs.md`. Suspicions no probe confirmed stay as notes under `## Verifier`. One Verifier runs per delivery; a fix is proven by running `fsd check taste` again (a rule of the `fsd-taste` skill, not of the gate).

- **Task and files:** a task missing, invalid or outside `nook/bench` gives the same messages as `fsd check taste`. No Flavor: `no Flavor at nook/kitchen/<task>/flavor.md (run: write the Flavor first)`. No `proofs.md`: `no proofs.md (run: fsd check taste <task>)`. No `taste.md`: `no taste.md (run: write the Taste)`. Outside a git repository: `not a git repository (run: git init)`. Each of these stops the check.
- **Approvals:** `flavor.md: the Flavor is not approved (run: present the Flavor and write **Approved** with the user's words)` and `plan.md: the Tray is not approved (run: present the Tray and write **Approved** with the user's words)` when the well-formed `**Approved**` line is missing.
- **Proofs at the last code commit:** the `**HEAD**` of `proofs.md` must be the last commit that changed anything outside the project's `nook/`; commits after it that touch only `nook/` owe no rerun. Otherwise `proofs.md: written at <sha>, code changed since at <sha> (run: fsd check taste <task>)`; with `HEAD` `none`, `proofs.md: no HEAD (run: commit, then fsd check taste <task>)`.
- **Proofs green:** `**Tree**` not `clean` is `proofs.md: the tree was dirty`; each row whose result is not `pass` is `proofs.md: <item>: <result>`; a Flavor item with no row is `proofs.md: A<n>: no row (run: fsd check taste <task>)`.
- **Tree now:** a changed or new file outside `nook/` is `tree dirty: <up to 5 paths> (run: commit, then fsd check taste <task>)`.
- **Findings:** no `## Findings` section is `taste.md: missing section: ## Findings`; no row and no `None - <probes>` is `taste.md: ## Findings: no rows and no None - <the probes run>`; an empty `Closed` is `taste.md:<line>: finding not closed: <finding>`; a `Closed` that is neither a commit git knows nor `user: "<words>"` is `taste.md:<line>: closed by neither a commit nor the user's words`.
- Fenced blocks (```) do not count. `fsd task done` does not run this gate.

The skill `fsd-taste` writes `## Findings`, has the findings fixed and closed, runs `fsd check taste` again over the fixes, then `fsd check done <task>`, and only then reports the delivery done. The Taste template and example (`src/skills/fsd-taste/templates`, `docs/templates`) follow it.

## Inputs

- `fsd check done <task>`: `<task>` is the slug of a task in `nook/bench` (`docs/spec/task-files/flavor.md#45-tasks-in-nook`).

## Outputs and messages

- `done check: ok`, exit 0, or one line per problem and `done check: <n> problem(s)`, exit 1.
- The stop messages above, alone, exit 1.

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | a delivery is reported done with code changed after its proofs ran | A3 |
| N2 | a delivery is reported done with a Verifier finding left open | A5 |
| N3 | a delivery is reported done on a Flavor or a Tray the user did not approve | A2 |

## External behavior

None - no third party is touched; the command reads local files and runs git.

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Platform of `fsd check done` | every platform | it runs git but no shell, and git runs on Windows | y - Q5 delegated |

**Open questions:** none - all resolved or logged above.

## Answers

- Q1 command: "New `fsd check done <task>` (Recommended)" - A1
- Q2 findings: "`## Findings` table (Recommended)" - A5, A7
- Q3 rounds: "Skill rule only (Recommended)" - Out of scope
- Q4 task done: "No, the skill runs the gate (Recommended)" - Out of scope
- Q5 Windows, delegated: "siga ate o craving, finalzie tudo e escreva um arquivo decisions.md infromando todas decisooes toomadas autonomamente" - Assumptions

## Acceptance

### A1 A finished delivery passes

WHEN the Flavor and the Tray are approved, `proofs.md` is green at the last code commit, the tree is clean and every finding is closed, THEN `fsd check done <task>` SHALL print `done check: ok` and exit 0.

### A2 Both approvals are required

IF the Flavor or the Tray has no well-formed `**Approved**` line THEN `fsd check done` SHALL print `the Flavor is not approved (…)` or `the Tray is not approved (…)` and exit 1.

### A3 Proofs must be at the last code commit

IF a commit after the `**HEAD**` of `proofs.md` changed a file outside `nook/` THEN `fsd check done` SHALL print `proofs.md: written at <sha>, code changed since at <sha> (run: fsd check taste <task>)` and exit 1.
- a later commit touching only `nook/` → accepted

### A4 Proofs must be green and the tree clean

IF a `proofs.md` row is not `pass`, a Flavor item has no row, `proofs.md` recorded a dirty tree, or a file outside `nook/` is changed now, THEN `fsd check done` SHALL print the problem and exit 1.

### A5 Every finding is closed

IF a `## Findings` row has an empty `Closed`, or a `Closed` that is neither a commit git knows nor `user: "<words>"`, or the section has no row and no `None - <probes>`, THEN `fsd check done` SHALL print the problem with its line and exit 1.
- `3f2a9c1` (exists) → closed; `user: "ship it, known limit"` → closed; `later` → refused

### A6 Missing pieces stop the check

IF the task is missing or outside `nook/bench`, or the Flavor, `proofs.md` or `taste.md` does not exist, or the project is not a git repository, THEN `fsd check done` SHALL print the matching stop message alone and exit 1.

### A7 The skill and templates use Findings and run the gate

The Taste template and example SHALL have `## Findings` and no `## Failures`, and the `fsd-taste` skill SHALL run `fsd check done <task>` after `fsd check taste` before it reports the delivery done.
