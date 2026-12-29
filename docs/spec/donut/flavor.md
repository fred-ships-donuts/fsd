# fsd donut

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

> Changed by the donut-folder delivery (its Flavor travels in its donut folder, `bakery/<dir>/donut-folder/flavor.md`): the status lives in `donut.yaml` (`planning`, `in_progress`, `done`, `archived`, `declined`), not in a `prep.md` frontmatter; `donut new` creates only `donut.yaml`, in `planning`; tasks are `fry/<NN>-<slug>.yaml`; `donut list --json` is `schema: 2`; `donut discard` and `donut migrate` are added. Where this spec says otherwise, that Flavor wins.

> Changed by the closed-circuit delivery (`bakery/<dir>/closed-circuit/flavor.md`): `fry add` and `fry start` need the Prep closed; `fry done` and `fry skip` print the next skill to call.

## Behavior

### 5.5 `fsd donut`

Non-interactive commands (they do not require a TTY) over the donuts in `<cwd>/bakery/` (4.5). They serve the user and the agent, which calls them through the skills. `<donut>` is the slug, and `<n>` is the task number (`1` and `01` are the same). Messages are in English; an error goes to stderr with exit 1 and changes nothing.

| Command | Effect | Success output |
|---|---|---|
| `donut new "<title>" [--json]` | Creates `bakery/bench/<donut>/prep.md` with `status: in_progress`, the dates and the title as `#`. | `created bakery/bench/<donut>/prep.md`; with `--json`, the object `{"schema": 1, "donut": "<slug>", "path": "bakery/bench/<donut>/prep.md"}` instead of the line |
| `donut list [--all] [--json]` | Lists the donuts in the `bench` and the `rack` (with `--all`, also in the `fridge`), one per line, in aligned columns: slug, status and closed/total tasks. The order is `bench`, `rack`, `fridge` and, within each, by slug. Without `bakery/`, the list is empty (exit 0). | lines `<slug>  <status>  <closed>/<total>` |
| `fry add <donut> "<title>" [--description <text>] [--json]` | Creates the next `fry-NN-<slug>.yaml` with `status: pending`. | `created bakery/bench/<donut>/fry-<NN>-<slug>.yaml`; with `--json`, the object `{"schema": 1, "donut": "<donut>", "task": <n>, "path": "bakery/bench/<donut>/fry-<NN>-<slug>.yaml"}` instead of the line |
| `fry start <donut> <n>` | Task to `in_progress`. | `task <NN> in_progress` |
| `fry done <donut> <n>` | Task to `done`. | `task <NN> done` |
| `fry skip <donut> <n>` | Task to `skipped` (closed without being done). | `task <NN> skipped` |
| `donut takeout <donut> [--yes]` | Requires all tasks closed (`done` or `skipped`; a donut with no tasks qualifies) and `fsd check takeout <donut>` passing. Without `--yes`, prints `would move <donut> to bakery/rack (ask the user, then run: fsd donut takeout <donut> --yes)` with exit 1 and moves nothing. With it, writes `status: done` and moves the folder to `bakery/rack/`. | `moved <donut> to bakery/rack` |
| `donut archive <donut>` | Only for a donut in the `rack`. Writes `status: archived` and moves it to `bakery/fridge/`. | `moved <donut> to bakery/fridge` |

**Output for the agent (`--json`).** `donut list --json` prints a single JSON object to stdout, with the same filter and order as the text:

```json
{
  "schema": 1,
  "donuts": [
    { "slug": "login-oauth", "status": "in_progress", "dir": "bench",
      "tasks": { "total": 3, "done": 1, "skipped": 1, "pending": 0, "inProgress": 1 } },
    { "slug": "quebrada", "status": null, "dir": "bench", "tasks": null,
      "invalid": "prep.md: frontmatter is not a map" }
  ]
}
```

`dir` is `bench`, `rack` or `fridge`. For an invalid donut, `invalid` carries the reason (`<file>: <reason>`). `status` is `null` when the `prep.md` could not be read, and `tasks` is `null` when the `prep.md` or any task could not be read (including a donut folder that cannot be listed). A donut that is invalid only because folder and status disagree has `status` and `tasks` filled in, plus `invalid`. Without `bakery/`, the output is `{"schema": 1, "donuts": []}`. This format is the contract with the agent: within the same `schema`, it only gains fields; changing or removing a field bumps the `schema`. The text output may change freely. `donut new --json` and `fry add --json` print, instead of the `created …` line, an object with `schema: 1`, `donut` (the slug) and `path` (the same text the line prints after `created `, relative to the project root, with `/`); `fry add` also has `task`, the task number as an integer (`1`, not `"01"`). The same rules as `list` apply: within the same `schema`, it only gains fields. With `--json`, an error is still text on `stderr`, exit 1 and empty `stdout`. The other commands (`fry start|done|skip`, `donut takeout`, `donut archive`) have no `--json` in this version; the skill reads the exit code and the success line.

**Errors that state the next step.** Every `donut` and `fry` error ends with the command that fixes it, in parentheses, so the agent can correct it on its own:

| Error (exit 1) | End of the message |
|---|---|
| `donut <slug> already exists in bakery/<dir>` | `(run: fsd donut list --all)` |
| `title produces an empty name (use latin letters)` | (no command) |
| `<slug> is a reserved name` | (no command) |
| `no bakery/ or .fsd/ here: run from the project root` | (no command: the message already says what to do) |
| `donut <donut> not found` | `(run: fsd donut list --all)` |
| `donut <donut> is not in bakery/bench: it is in bakery/<dir>` (`fry` and `takeout`) | `(run: fsd donut new "<new title>")` when it is in the `rack` or the `fridge` |
| `donut <donut> is not in bakery/rack: it is in bakery/bench` (`archive`) | `(run: fsd donut takeout <donut>)`, which asks for `--yes` |
| `task <n> not found in donut <donut>` | `(run: fsd donut list)` |
| `invalid task number <n>: use a whole number from 1` | (no command) |
| `<Stage> not closed` or `<Stage> changed after approval, sha <old> now <now>`, the first stage that is open (`takeout`) | `(call the skill <skill>, then fsd approve <stage> <donut>)` |
| `Fry not closed: open tasks 01, 03` (`takeout`) | `(call the skill fsd-fry)` |
| `donut <donut> is invalid: <reason>` | `(fix <file> and run again)` |
| `<file> changed while writing, try again` | (no command: repeat the same one) |
| `another fsd run is in progress` | (no command: repeat when it finishes) |
| `donut <donut> is in use by another program, close it and try again` | (no command) |

Repeating a command is not an error, because the agent sometimes repeats a command after a timeout. Changing the status of a task that already has that status prints `step <NN> already <status>` with exit 0 and nothing is written. `donut takeout` on a donut that is already in the `rack` with `status: done` prints `donut <donut> already done` with exit 0, and `donut archive` on a donut that is already in the `fridge` with `status: archived` prints `donut <donut> already archived` with exit 0; nothing is written and the engine does not even run. These remain errors: an inconsistent state (folder × status, which is `invalid`) and `archive` of a donut that is still in the `bench`. `<n>` is an integer ≥ 1, compared by value (`1` = `01`). A title that starts with `-` goes after `--` (`fsd donut new -- "-x"`). `fsd donut` and `fsd fry` without a subcommand show the help with exit 1. The root options (`-u`, `-s`, `-f`) are not read inside `task`: `fsd donut new x -f` is a usage error of the subcommand (unknown option, exit 1, nothing created), never the root `--force`. In `new`, `createdAt` and `updatedAt` are the same instant.

**Writing.** The `donut new` and `fry` commands write a single file through `core/fs.ts` (`updateTextFile`, which rereads and compares the content before the rename, 4.5), without the engine and without a journal. Before checking and writing, however, they take the project lock, `.fsd/cache/lock` (created with `O_EXCL`, with the pid and the start time, and deleted at the end, also on error; 6.9): if another run is in progress (the lock belongs to a live process, or there is a live `run-<id>/`, for example from a `donut takeout` of another process), they exit with `another fsd run is in progress` and exit 1, writing nothing. Whoever holds the lock holds it only around the check and the write. `donut takeout` and `donut archive` change the `prep.md` and move the folder, so they run through the engine's transaction core (6.9, 9): a failure or `ctrl+c` leaves the donut where it was, with its previous status, and the lock and recovery apply. The "tasks closed" check and the snapshot of the `prep.md` are redone in the verification, already holding the lock. Because the lock is taken before computing the `NN` and writing, two **simultaneous** `fry add` on the same donut do not compute the same number: one writes and the other exits with `another fsd run is in progress`; and a `step` no longer lands between the verification and the `commit` of a `donut takeout`. A lock from a process that died is taken over (it rereads the file and deletes it only if it is the same; the residual race between the reread and the delete is accepted); the lock is never waited for. The order is: rewrite the `prep.md` while still at the source, and only then move the folder. Undoing a move moves it back, and the journal is undone from the end to the start. The verification also ensures that the destination (`rack/<donut>` or `fridge/<donut>`) does not exist: on Linux, renaming a folder over an empty folder silently replaces it. A donut neither writes nor creates the `installed.json`. If the system refuses the move because a program holds the folder open (`EPERM`/`EBUSY`, common on Windows), the donut stays where it was and prints `donut <donut> is in use by another program, close it and try again` (exit 1).

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | a donut is lost or left half moved after a failure | A3 |
| N2 | the CLI loses a field, a YAML comment or another process's edit of a task | A2 |

## External behavior

None - the commands use only the local file system.

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

### A1 12.34 `fsd donut new "Login OAuth"` creates `bakery/bench/login-oauth/prep.md` with `status: in_progress`; repeating the title (or a slug that already exists in the `rack` or the `fridge`) exits with exit 1 without changing anything.

WHEN the user runs `fsd donut new "Login OAuth"` THEN fsd SHALL create `bakery/bench/login-oauth/prep.md` with `status: in_progress`, and IF the slug already exists in the `bench`, the `rack` or the `fridge` THEN it SHALL exit 1 and change nothing.

### A2 12.35 `fsd fry add` numbers the tasks `01`, `02`, … and never reuses a number; `start`, `done` and `skip` change only `status` and `updatedAt`, preserving the other fields and the YAML comments; an edit to the file by another process during the command is not lost.

WHEN the user runs `fsd fry add` THEN fsd SHALL number the tasks `01`, `02`, … and SHALL never reuse a number; `start`, `done` and `skip` SHALL change only `status` and `updatedAt`, keeping the other fields and the YAML comments, and SHALL NOT lose an edit another process makes to the file during the command.

### A3 12.36 `fsd donut takeout` only moves to `bakery/rack/` with all tasks closed (`done` or `skipped`), and `fsd donut archive` only moves from the `rack` to the `fridge`; in both, the folder and the `status` always match, and a failure injected at any point (including after the move) leaves the donut where it was, whole and with its previous status.

The commands `fsd donut takeout` and `fsd donut archive` SHALL move a donut only from the `bench` with every task closed to the `rack`, and only from the `rack` to the `fridge`, keeping folder and `status` matched, and IF a failure happens at any point THEN they SHALL leave the donut where it was, whole and with its previous status.

### A4 12.37 `fsd donut list` shows the donuts in the `bench` and the `rack` with their `done/total` tasks; with `--all`, also those in the `fridge`; an unreadable donut, or one whose folder and status disagree, appears as `invalid` and does not break the listing.

WHEN the user runs `fsd donut list` THEN fsd SHALL show the donuts of the `bench` and the `rack` with their `done/total` tasks (with `--all`, also the `fridge`), and SHALL show an unreadable donut, or one whose folder and status disagree, as `invalid` without breaking the listing.

### A5 12.39 `fsd donut list --json` prints `{"schema": 1, "donuts": [...]}`, with `slug`, `status`, `dir`, `tasks` (`total`, `done`, `skipped`, `pending`, `inProgress`) and, for invalid ones, `invalid`; each `fsd donut` error ends with the command that fixes it, when there is one; repeating `donut takeout`, `donut archive` or a task change already made exits with exit 0 without writing anything.

WHEN the user runs `fsd donut list --json` THEN fsd SHALL print `{"schema": 1, "donuts": [...]}` with `slug`, `status`, `dir`, `tasks` and, for an invalid donut, `invalid`; each `fsd donut` error SHALL end with the command that fixes it when there is one, and repeating a change already made SHALL exit 0 and write nothing.
