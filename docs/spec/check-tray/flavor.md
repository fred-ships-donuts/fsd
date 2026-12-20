# fsd check tray

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/check-flavor/flavor.md#behavior — the Flavor is approved before the Tray starts

**Approved**: 2026-12-20 - user: "aprovado, faz o commit"

## Behavior

The Tray (`nook/bench/<task>/plan.md`) becomes a plan of slices that the user approves before any Step. Each delivery item keeps its `### <n> <title>` heading inside `## Delivery order` (so Step anchors such as `tray.md#1-add-the-export-command` do not change), and its first line is `Closes: A1, A2`: the Flavor items it delivers. `## Proofs` gains a required `Build:` line with the project's whole build, type check, lint and full test suite, each command between backticks and separated by `;`, or `Build: none - <why>`. When the user approves the Tray, the line `**Approved**: <YYYY-MM-DD> - user: "<their words>"` goes under its `# <title>`.

`fsd check tray <task>` checks `nook/bench/<task>/plan.md` against `nook/kitchen/<task>/flavor.md` before the Tray is presented. It reads two files and runs no command or git, so it runs on every platform. Non-interactive, project scope, English; exit 0 when nothing is wrong, exit 1 otherwise. Each problem is one line `plan.md:<line>: <message>`, or `plan.md: <message>` with no line, then `tray check: <n> problem(s)`; with none, `tray check: ok`.

- **Flavor approved:** a Flavor with no well-formed `**Approved**` line is `the Flavor is not approved (run: present the Flavor and write **Approved** with the user's words)`, and nothing else is checked.
- **Sections:** `## Delivery order`, `## Proofs`, `## Files touched` and `## Out of scope`; each missing one is `missing section: ## <name>`.
- **Delivery items:** the `### <n> <title>` headings under `## Delivery order`. None is `no delivery items`; a number twice is `<n>: duplicate number`; a first non-empty line that is not `Closes: <ids>` is `<n>: no Closes line`; an id the Flavor lacks is `<n>: closes A<k>, not in the Flavor`; a Flavor item no delivery item closes is `A<k>: closed by no delivery item`.
- **Proofs:** no `Run <name>:` line is `no Run line in ## Proofs`; no `Build:` line is `no Build line in ## Proofs`; a Flavor item with no `A<n>:` line is `A<n>: no proof in ## Proofs`; a proof of an item the Flavor lacks is `A<n>: proof of an item the Flavor lacks`; a `run <name>` proof with no such `Run` line is `A<n>: no such run <name>`.
- **Approved:** when present under the Tray's title, it must read `**Approved**: <YYYY-MM-DD> - user: "<words>"`, else `malformed **Approved** line`. The Tray's approval is required later, by the closing gate.
- Fenced blocks (```) do not count.

`fsd check taste <task>` runs each `Build:` command once, after the `Run` commands, one at a time. A command that exits non-zero adds the row `Build` with `fail - exit <code>` and fails the check; one that exits 0 adds a `pass` row. `Build: none - <why>` runs nothing. A Tray with no `Build:` line is checked as today.

The skill `fsd-tray` writes `Closes:` under each delivery item and the `Build:` line, runs `fsd check tray <task>`, presents the Tray and stops for approval, then writes `**Approved**` only with the user's words. The template, the example (`src/skills/fsd-tray/templates`, `docs/templates`) follow it, and the example passes the gate with the Flavor example.

## Inputs

- `fsd check tray <task>`: `<task>` is the slug of a task in `nook/bench` (`docs/spec/task-files/flavor.md#45-tasks-in-nook`).
- `Build: \`<command>\`; \`<command>\`` or `Build: none - <why>` in the Tray's `## Proofs`.

## Outputs and messages

- `tray check: ok`, exit 0, or one line per problem and `tray check: <n> problem(s)`, exit 1.
- Task missing, invalid or outside `nook/bench`: the same messages as `fsd check taste` (`task <task> not found …`, `task <task> is not in nook/bench: …`), exit 1.
- No Flavor: `no Flavor at nook/kitchen/<task>/flavor.md (run: write the Flavor first)`, exit 1.
- `proofs.md` gains `| Build | <command> | pass |` or `| Build | <command> | **fail - exit <code>** |` per command.

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | a Flavor item that no delivery item closes passes the Tray gate | A4 |
| N2 | a delivery passes the Taste while the project's build is red | A7 |
| N3 | the Tray is checked against a Flavor the user did not approve | A2 |

## External behavior

None - no third party is touched; the commands read local files and run the project's own commands.

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Platform of `fsd check tray` | every platform | it reads two files and runs no shell or git, like `fsd check flavor` | y - same as Q5 of check-flavor |

**Open questions:** none - all resolved or logged above.

## Answers

- Q1 slice format: "Heading unchanged + Closes line (Recommended)" - A3, A4
- Q2 build line: "Required now, taste runs it (Recommended)" - A5, A7
- Q3 must never mechanism: "In the Rise, later (Recommended)" - Out of scope
- Q4 slice gate: "No, Done when is enough (Recommended)" - Out of scope
- Q5 of check-flavor, Windows: "sim" - Assumptions

## Acceptance

### A1 Missing Tray sections are named

IF a Tray section is missing THEN `fsd check tray <task>` SHALL print `plan.md: missing section: ## <name>` for each one and exit 1.

### A2 An unapproved Flavor stops the check

IF the Flavor has no well-formed `**Approved**` line THEN `fsd check tray` SHALL print `the Flavor is not approved (run: present the Flavor and write **Approved** with the user's words)` and exit 1.

### A3 Each delivery item says what it closes

IF a delivery item has no `Closes:` line, closes an id the Flavor lacks, or repeats a number, or there is no delivery item, THEN `fsd check tray` SHALL print the problem with its line and exit 1.
- `Closes: A1, A2` → ok; `Closes: A9` with no A9 → `1: closes A9, not in the Flavor`

### A4 Every Flavor item is closed

IF a Flavor item is closed by no delivery item THEN `fsd check tray` SHALL print `plan.md: A<k>: closed by no delivery item` and exit 1.

### A5 Proofs name the runs, the build and every item

IF `## Proofs` has no `Run` line, no `Build:` line, an item with no proof, a proof of an unknown item, or a `run` with no such `Run`, THEN `fsd check tray` SHALL print the problem and exit 1.
- `Build: none - no build step` → accepted

### A6 A malformed Tray approval is refused

IF the Tray has an `**Approved**` line that does not read `**Approved**: <YYYY-MM-DD> - user: "<words>"` THEN `fsd check tray` SHALL print `malformed **Approved** line` and exit 1; with no such line it SHALL not complain.

### A7 The Taste runs the build

WHEN `fsd check taste` finds a `Build:` line THEN it SHALL run each command once and add a `Build` row per command, `pass` on exit 0 and `fail - exit <code>` otherwise, and exit 1 when one fails.
- `Build: none - <why>` → no command and no row; no `Build:` line → no row

### A8 The shipped example passes and the skill runs the gate

The Tray example `tray.example.md` SHALL pass `fsd check tray` against the Flavor example with `tray check: ok`, and the `fsd-tray` skill SHALL run `fsd check tray <task>` before presenting the Tray.

### A9 A missing task or Flavor stops the check

IF the task is missing, invalid or outside `nook/bench`, or `nook/kitchen/<task>/flavor.md` does not exist, THEN `fsd check tray` SHALL print the same message as `fsd check taste` or `no Flavor at nook/kitchen/<task>/flavor.md (run: write the Flavor first)` and exit 1.
