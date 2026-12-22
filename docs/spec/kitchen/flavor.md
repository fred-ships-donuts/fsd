# Kitchen files in bakery/

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves; the project context reaches the agent on purpose

## Behavior

Author's decision (PM, 2026-11-15). Project scope only (`<cwd>/bakery/kitchen/`); the global scope has no `bakery/`.

**Files.** Directly in `bakery/kitchen/` there can be exactly four files, all optional, in plain Markdown, with no frontmatter:

| File | Format | Purpose | Author |
|---|---|---|---|
| `rules.md` | Markdown | project rules | user |
| `settings.md` | Markdown | preferences | user |
| `context.md` | Markdown | project context | user |
| `decisions.md` | Markdown, one `## AD-<NNN> <title>` per decision | the project's one-way technical decisions, numbered, valid for every donut | the agent, only with the user's approval (author's decision, 2026-12-21) |

**Only the user writes, except `decisions.md`.** The CLI never creates, edits, moves or validates these files. There is no `fsd` command for the Kitchen. The agent writes only `decisions.md`, and only to add an entry: when the user accepts a Rise, the `fsd-rise` skill appends each `## Landing` decision as the next `AD-<NNN>` (three digits, from `AD-001`), with `Date`, `Decision`, `Why` and `Donut` (`kitchen/<donut>/rise.md#landing`). It never edits or removes an entry; a decision that changes is a new entry that names the one it replaces (`Replaces: AD-<NNN>`).

**Installation creates nothing.** The Install flow (and `fsd init`) creates none of them: `bakery/kitchen/` stays empty, as `docs/spec/state/flavor.md` says (lines 35 and 37: "`bakery/kitchen/`, `bakery/bakers/` | user workspace, created empty") and as criterion A6 12.20 of that Flavor confirms.

**Anything else is ignored.** Any other loose file or folder directly in `bakery/kitchen/` is ignored by the skill. The `<slug>/` folders (Craving, Flavor, Rise; see `docs/FSD-DIRECTORY-STRUCTURE.md`) are something else and stay as they are.

**Reading by the `fsd-bakery-donuts` skill.**
1. Reads each file that exists when it plans a donut ("Plan" step, before proposing the tasks). Only at that moment; never to run a task.
2. Fixed order: `rules.md`, `settings.md`, `context.md`, `decisions.md`.
3. Reads at most 200 lines per file. A larger file is read up to line 200 and the skill warns the user that it cut it.
4. A missing or empty file is skipped silently: no error, no mention, and the skill does not ask the user to create it.

## Inputs

- The four exact names, in lowercase: `rules.md`, `settings.md`, `context.md`, `decisions.md`.
- Location: `<cwd>/bakery/kitchen/`, project scope only.
- Limit: 200 lines per file, counted by line breaks (the last line without a final line break counts).
- "Empty" = zero bytes or only whitespace.

## Outputs and messages

One warning per cut file, shown to the user once per planning (not per task):

- `rules.md: only the first 200 lines were read.`

The file name changes with the case (`settings.md`, `context.md`, `decisions.md`). No other message and no new exit code: the reading belongs to the skill, not to the CLI.

## Edge cases

- Missing or empty file: skipped silently.
- File with exactly 200 lines: read in full, without a warning.
- A folder named `rules.md` (or another of the four names) is not a file: ignored like any entry outside the list.
- Symbolic link: the skill reads what the user put there. It reads through a link to a regular file; it ignores, without a message, a link to a folder or a broken link (same rule as the donut folders, 4.5).
- Binary file or file not in UTF-8: it is read as text and may come out as garbage; the content is the user's responsibility, without validation.
- `notes.md`, or any name outside the four, loose in `bakery/kitchen/`: ignored.
- The `fsd donut` commands neither read nor change these files.

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | fsd creates, changes or deletes a Kitchen file the user wrote | A1, A6 |
| N2 | the agent edits or removes an earlier `AD-<NNN>` entry of `decisions.md` | A7 |

## External behavior

None - no third party is relied on; the files are plain Markdown that the agent reads.

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

### A1 `fsd init` in an empty project leaves `bakery/kitchen/` empty

WHEN the user confirms the Install flow in the project scope of an empty project THEN fsd SHALL leave `bakery/kitchen/` empty.

Check: Confirm the Install flow in the project scope and run `ls -A bakery/kitchen`: it lists nothing.

### A2 With the three files present, the skill reads them in order before proposing the tasks

WHEN `rules.md`, `settings.md` and `context.md` exist and the user asks to plan a donut THEN the `fsd-bakery-donuts` skill SHALL read them in that order before it proposes the tasks.

Check: Create `rules.md`, `settings.md` and `context.md` with one distinct line each, ask the `fsd-bakery-donuts` skill to plan a donut: it reads `rules.md`, `settings.md` and `context.md`, in that order, before proposing the tasks.

### A3 A 250-line `rules.md` is read up to line 200 and the user is warned

IF a Kitchen file has more than 200 lines THEN the `fsd-bakery-donuts` skill SHALL use only its first 200 lines and SHALL show `<file>: only the first 200 lines were read.` once per planning.

Check: Create `rules.md` with 250 numbered lines and ask for the planning of a donut: the skill uses up to line 200, not 201, and shows `rules.md: only the first 200 lines were read.` once.

### A4 A missing or empty file produces no error and no message

IF a Kitchen file is missing or empty THEN the `fsd-bakery-donuts` skill SHALL skip it with no error, no mention and no request to create it.

Check: Leave `settings.md` missing and `context.md` with zero bytes, plan a donut: no error, no mention of these files, no request to create them.

### A5 A loose `notes.md` is ignored

The `fsd-bakery-donuts` skill SHALL ignore every file in `bakery/kitchen/` other than `rules.md`, `settings.md`, `context.md` and `decisions.md`.

Check: Create `bakery/kitchen/notes.md` with a single line and plan a donut: the skill does not use that line.

### A6 `fsd donut list` and the other `fsd donut` commands do not touch these files

The `fsd donut` commands SHALL neither read nor change the files of `bakery/kitchen/`.

Check: Run `sha256sum bakery/kitchen/*.md` before and after `fsd donut list`, `fsd donut new` and `fsd donut takeout`: the sums are equal.

### A7 An accepted Rise adds its one-way decisions to `decisions.md`

WHEN the user accepts a Rise whose `## Landing` has two decisions THEN the `fsd-rise` skill SHALL append them to `bakery/kitchen/decisions.md` as the next two `## AD-<NNN>` entries, each with `Date`, `Decision`, `Why` and `Donut`, and SHALL leave every earlier entry unchanged; the next planning of a donut reads them after `context.md`.
