# fsd task

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

### 5.5 `fsd task`

Non-interactive commands (they do not require a TTY) over the tasks in `<cwd>/nook/` (4.5). They serve the user and the agent, which calls them through the `fsd-nook-tasks` skill. `<task>` is the slug, and `<n>` is the step number (`1` and `01` are the same). Messages are in English; an error goes to stderr with exit 1 and changes nothing.

| Command | Effect | Success output |
|---|---|---|
| `task new "<título>" [--json]` | Creates `nook/bench/<slug>/plan.md` with `status: in_progress`, the dates and the title as `#`. | `created nook/bench/<slug>/plan.md`; with `--json`, the object `{"schema": 1, "task": "<slug>", "path": "nook/bench/<slug>/plan.md"}` instead of the line |
| `task list [--all] [--json]` | Lists the tasks in the `bench` and the `rack` (with `--all`, also in the `fridge`), one per line, in aligned columns: slug, status and closed/total steps. The order is `bench`, `rack`, `fridge` and, within each, by slug. Without `nook/`, the list is empty (exit 0). | lines `<slug>  <status>  <fechados>/<total>` |
| `task step add <task> "<título>" [--description <texto>] [--json]` | Creates the next `NN-<slug>.yaml` with `status: pending`. | `created nook/bench/<task>/<NN>-<slug>.yaml`; with `--json`, the object `{"schema": 1, "task": "<task>", "step": <n>, "path": "nook/bench/<task>/<NN>-<slug>.yaml"}` instead of the line |
| `task step start <task> <n>` | Step to `in_progress`. | `step <NN> in_progress` |
| `task step done <task> <n>` | Step to `done`. | `step <NN> done` |
| `task step skip <task> <n>` | Step to `skipped` (closed without being done). | `step <NN> skipped` |
| `task done <task>` | Requires all steps closed (`done` or `skipped`; a task with no steps qualifies). Writes `status: done` and moves the folder to `nook/rack/`. | `moved <task> to nook/rack` |
| `task archive <task>` | Only for a task in the `rack`. Writes `status: archived` and moves it to `nook/fridge/`. | `moved <task> to nook/fridge` |

**Output for the agent (`--json`).** `task list --json` prints a single JSON object to stdout, with the same filter and order as the text:

```json
{
  "schema": 1,
  "tasks": [
    { "slug": "login-oauth", "status": "in_progress", "dir": "bench",
      "steps": { "total": 3, "done": 1, "skipped": 1, "pending": 0, "inProgress": 1 } },
    { "slug": "quebrada", "status": null, "dir": "bench", "steps": null,
      "invalid": "plan.md: frontmatter is not a map" }
  ]
}
```

`dir` is `bench`, `rack` or `fridge`. For an invalid task, `invalid` carries the reason (`<arquivo>: <motivo>`). `status` is `null` when the `plan.md` could not be read, and `steps` is `null` when the `plan.md` or any step could not be read (including a task folder that cannot be listed). A task that is invalid only because folder and status disagree has `status` and `steps` filled in, plus `invalid`. Without `nook/`, the output is `{"schema": 1, "tasks": []}`. This format is the contract with the agent: within the same `schema`, it only gains fields; changing or removing a field bumps the `schema`. The text output may change freely. `task new --json` and `task step add --json` print, instead of the `created …` line, an object with `schema: 1`, `task` (the slug) and `path` (the same text the line prints after `created `, relative to the project root, with `/`); `step add` also has `step`, the step number as an integer (`1`, not `"01"`). The same rules as `list` apply: within the same `schema`, it only gains fields. With `--json`, an error is still text on `stderr`, exit 1 and empty `stdout`. The other task commands (`step start|done|skip`, `done`, `archive`) have no `--json` in this version; the skill reads the exit code and the success line.

**Errors that state the next step.** Every `task` error ends with the command that fixes it, in parentheses, so the agent can correct it on its own:

| Error (exit 1) | End of the message |
|---|---|
| `task <slug> already exists in nook/<dir>` | `(run: fsd task list --all)` |
| `title produces an empty name (use latin letters)` | (no command) |
| `<slug> is a reserved name` | (no command) |
| `no nook/ or .fsd/ here: run from the project root` | (no command: the message already says what to do) |
| `task <task> not found` | `(run: fsd task list --all)` |
| `task <task> is not in nook/bench: it is in nook/<dir>` (steps and `done`) | `(run: fsd task new "<novo título>")` when it is in the `rack` or the `fridge` |
| `task <task> is not in nook/rack: it is in nook/bench` (`archive`) | `(run: fsd task done <task>)` |
| `step <n> not found in task <task>` | `(run: fsd task list)` |
| `invalid step number <n>: use a whole number from 1` | (no command) |
| `task <task> has open steps: 01, 03` (`done`) | `(run: fsd task step done <task> 01)`, with the first open step |
| `task <task> is invalid: <motivo>` | `(fix <arquivo> and run again)` |
| `<arquivo> changed while writing, try again` | (no command: repeat the same one) |
| `another fsd run is in progress` | (no command: repeat when it finishes) |
| `task <task> is in use by another program, close it and try again` | (no command) |

Repeating a command is not an error, because the agent sometimes repeats a command after a timeout. Changing the status of a step that already has that status prints `step <NN> already <status>` with exit 0 and nothing is written. `task done` on a task that is already in the `rack` with `status: done` prints `task <task> already done` with exit 0, and `task archive` on a task that is already in the `fridge` with `status: archived` prints `task <task> already archived` with exit 0; nothing is written and the engine does not even run. These remain errors: an inconsistent state (folder × status, which is `invalid`) and `archive` of a task that is still in the `bench`. `<n>` is an integer ≥ 1, compared by value (`1` = `01`). A title that starts with `-` goes after `--` (`fsd task new -- "-x"`). `fsd task` and `fsd task step` without a subcommand show the help with exit 1. The root options (`-u`, `-s`, `-f`) are not read inside `task`: `fsd task new x -f` is a usage error of the subcommand (unknown option, exit 1, nothing created), never the root `--force`. In `new`, `createdAt` and `updatedAt` are the same instant.

**Writing.** The `new` and `step` commands write a single file through `core/fs.ts` (`updateTextFile`, which rereads and compares the content before the rename, 4.5), without the engine and without a journal. Before checking and writing, however, they take the project lock, `.fsd/cache/lock` (created with `O_EXCL`, with the pid and the start time, and deleted at the end, also on error; 6.9): if another run is in progress (the lock belongs to a live process, or there is a live `run-<id>/`, for example from a `task done` of another process), they exit with `another fsd run is in progress` and exit 1, writing nothing. Whoever holds the lock holds it only around the check and the write. `task done` and `task archive` change the `plan.md` and move the folder, so they run through the engine's transaction core (6.9, 9): a failure or `ctrl+c` leaves the task where it was, with its previous status, and the lock and recovery apply. The "steps closed" check and the snapshot of the `plan.md` are redone in the verification, already holding the lock. Because the lock is taken before computing the `NN` and writing, two **simultaneous** `task step add` on the same task do not compute the same number: one writes and the other exits with `another fsd run is in progress`; and a `step` no longer lands between the verification and the `commit` of a `task done`. A lock from a process that died is taken over (it rereads the file and deletes it only if it is the same; the residual race between the reread and the delete is accepted); the lock is never waited for. The order is: rewrite the `plan.md` while still at the source, and only then move the folder. Undoing a move moves it back, and the journal is undone from the end to the start. The verification also ensures that the destination (`rack/<slug>` or `fridge/<slug>`) does not exist: on Linux, renaming a folder over an empty folder silently replaces it. A task neither writes nor creates the `installed.json`. If the system refuses the move because a program holds the folder open (`EPERM`/`EBUSY`, common on Windows), the task stays where it was and prints `task <task> is in use by another program, close it and try again` (exit 1).

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Acceptance

### A1 12.34 `fsd task new "Login OAuth"` creates `nook/bench/login-oauth/plan.md` with `status: in_progress`; repeating the title (or a slug that already exists in the `rack` or the `fridge`) exits with exit 1 without changing anything.
### A2 12.35 `fsd task step add` numbers the steps `01`, `02`, … and never reuses a number; `start`, `done` and `skip` change only `status` and `updatedAt`, preserving the other fields and the YAML comments; an edit to the file by another process during the command is not lost.
### A3 12.36 `fsd task done` only moves to `nook/rack/` with all steps closed (`done` or `skipped`), and `fsd task archive` only moves from the `rack` to the `fridge`; in both, the folder and the `status` always match, and a failure injected at any point (including after the move) leaves the task where it was, whole and with its previous status.
### A4 12.37 `fsd task list` shows the tasks in the `bench` and the `rack` with their `done/total` steps; with `--all`, also those in the `fridge`; an unreadable task, or one whose folder and status disagree, appears as `invalid` and does not break the listing.
### A5 12.39 `fsd task list --json` prints `{"schema": 1, "tasks": [...]}`, with `slug`, `status`, `dir`, `steps` (`total`, `done`, `skipped`, `pending`, `inProgress`) and, for invalid ones, `invalid`; each `fsd task` error ends with the command that fixes it, when there is one; repeating `task done`, `task archive` or a step change already made exits with exit 0 without writing anything.
