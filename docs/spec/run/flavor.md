# Phased run after confirmation

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

### 6.9 Run after confirmation (phases)

When the summary is confirmed, the CLI does not start writing right away: it builds a **plan** (what to do with each skill, with the conflict choices already made) and runs it in phases, shown on screen with the state of each one (pending, in progress, done, failed). This applies to the Install flow and, with the same phases, to Delete (6.8), `update skill` (5.3) and `link skill` (5.4).

| Phase | What it does | Does it change what the user sees? |
|---|---|---|
| 1. Verify | Read only. Rereads the registry and the disk (they may have changed since the summary), recomputes the conflicts and compares them with the user's choices; checks write permission on the destinations and that the catalog is valid; recovers leftovers of a previous run (below). | No |
| 2. Prepare | Opens the run journal (below), creates any missing base structure (4.2) and copies each skill to a staging folder `<destino>.fsd-new-<id>`. | Only new directories and staging folders |
| 3. Apply | Per skill: moves what exists (previous version or replaced original) to the backup area, renames the staging folder to the destination and creates the link. | Yes |
| 4. Register | Writes `installed.json` at once (all skills of the run) and, in the Install flow, `config.json`, both atomically. This is the **point of no return**. | Yes |
| 5. Finish | Discards the backup area and the journal and shows the result. A failure here is only a warning: the result already holds. | No |

Rules:

1. **A failure in any phase 1 to 4 undoes the whole run** (not only the skill that failed): removes what was created, puts back what was moved and deletes the journal. Exit 1, with the phase, the skill and the reason. After phase 4 nothing is undone.
2. **Does Verify change the plan?** If the reread finds a conflict that the user did not decide (something appeared since the summary), the CLI writes nothing and goes back to the summary with the warning `state changed since the summary`. In `update skill` and `link skill`, which have no summary, it is an error with exit 1.
3. **Run journal.** Before the first change, the CLI creates `.fsd/cache/run-<id>/` with `journal.json` (each path created and each path moved, with the backup address) and the backup area where moved items go. Each change is recorded in the journal *before* it is made. This directory belongs to the run: created on demand (including by `update skill` and `link skill`, which do not create the base structure) and removed in phase 5 (or on undo); if `.fsd/cache` did not exist, it is removed too.
4. **Recovery.** In phase 1 of any run, if there is a `run-<id>/` of a run that is not alive (the `id` holds the pid and the start time), the CLI undoes it through the journal (puts back what was moved, removes what was created, deletes `run-<id>/`) and warns `recovered an interrupted run`. Before anything else, in the project scope, the run takes `.fsd/cache/lock` (`O_EXCL`, `{pid, startedAt}`; the same lock as the `donut new` and `fry` commands, 5.5) and releases it at the end, after the undo or Finish; with the lock of a live process, it ends with `another fsd run is in progress` and exit 1. If the previous run is still alive, this one ends with `another fsd run is in progress` and exit 1; nothing is changed. The live-run check comes **before** any recovery: with a live one, not even the dead ones are undone (the code before F-38 could undo the dead ones and only then stop).
5. **Cancelling during the phases.** `ctrl+c` (or `SIGINT`/`SIGTERM`) does not cut an operation in the middle: it marks the cancellation, the current operation finishes, the CLI undoes the previous ones and exits with `cancelled (changes undone)` and exit 130. A second `ctrl+c` during the undo is ignored. After phase 4, cancelling only skips phase 5 (the next run cleans up the backup).
6. **The run screen** lists the phases and, in phase 3, each skill with its state. The footer bar does not count the phases (steps 1 to 7 are already done). A failure shows the phase, the reason and `undone`.
7. **Nothing outside the plan.** The run only writes to the plan's paths, the journal and `installed.json`/`config.json`. Verify fails if the plan points outside `<raiz>/.fsd`, `<raiz>/bakery`, `<raiz>/.claude/skills` or the file `<raiz>/.claude/rules/versioning.md`.
8. **Failure injection point** (section 9): each operation (copy, move, create link, write registry, write config) goes through a set of operations that the tests replace to force a failure in any phase.

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | a failed run leaves part of an installation on disk | A2, A5 |
| N2 | two runs at the same time corrupt each other | A6 |

## External behavior

None - the run uses only the local file system, through Node's `fs`.

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

### A1 12.5 Installing again a skill that is already up to date changes nothing and ends with exit 0 (`skip (up to date)`).

WHEN the user installs again a skill that is already up to date THEN the run SHALL change nothing, SHALL show `skip (up to date)` and SHALL exit 0.

### A2 12.22 If copying, creating the link or registering fails, nothing of the attempt remains: the new folder, the link and the entry disappear, and what was moved (previous version or original) goes back in place. Exit 1.

IF copying, creating the link or registering fails THEN the run SHALL remove the new folder, the link and the entry, SHALL put back what it moved (the previous version or the original), and SHALL exit 1.

### A3 12.26 `ctrl+c` at any step before the summary is confirmed writes nothing, and an installation right after it ends without error, with no duplicated folder or link and no missing link.

IF the user presses `ctrl+c` at any step before the summary is confirmed THEN the wizard SHALL write nothing, and the next installation SHALL end with no error, no duplicated folder or link and no missing link.

### A4 12.30 After a crash in the middle of the run (leftovers `*.fsd-new-*`/`*.fsd-old-*`), the next installation recovers without a false conflict.

IF a crash left `*.fsd-new-*` or `*.fsd-old-*` in the middle of a run THEN the next installation SHALL recover with no false conflict.

### A5 12.31 After `enter` on the summary, the run goes through the phases Verify, Prepare, Apply, Register and Finish, visible on screen; a failure in any of the first four leaves the disk as it was before the confirmation, and the skills already applied in the same run are also undone.

WHEN the user presses `enter` on the summary THEN the run SHALL go through Verify, Prepare, Apply, Register and Finish, visible on screen, and IF any of the first four fails THEN it SHALL leave the disk as it was before the confirmation, undoing the skills already applied in the same run.

### A6 12.32 `ctrl+c` during the phases undoes and exits with 130; a process that died in the middle is recovered through the journal in the next run; two runs at the same time do not collide.

IF the user presses `ctrl+c` during the phases THEN the run SHALL undo and exit 130; a process that died in the middle SHALL be recovered through the journal in the next run, and two runs at the same time SHALL NOT collide.
