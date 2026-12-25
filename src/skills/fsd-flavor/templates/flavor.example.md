# Flavor (SPEC): export-report

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines
- Source: craving.md#expected-result — the analyst gets the report as a CSV file with one command

**Approved**: 2026-12-20 - user: "looks right, go ahead" - sha: d777d869647d

## Behavior

`report export <name>` writes `<name>.csv` in the current folder, one row per report line.

## Inputs

`<name>`: an existing report. `--out <dir>`: target folder (default: current).

## Outputs and messages

- Success: `exported <name>.csv (<n> rows)`, exit 0.
- Empty report: `nothing to export: <name> has no rows`, exit 1.

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | an empty report leaves an empty file behind | A2 |

## External behavior

None - the export reads the local report and writes a local file.

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| The file already exists | overwrite it | the user delegated it | y - Q2 delegated |

**Open questions:** none - all resolved or logged above.

## Answers

- Q1 header only: "a report with only the header is empty too" - A2
- Q2 existing file: "you decide" - Assumptions

## Acceptance

### A1 Export writes a CSV file

WHEN the analyst runs `report export sales` THEN the CLI SHALL create `sales.csv` with a header row and one row per report line, and exit 0.

### A2 Empty report is refused

IF the report has no rows THEN `report export` SHALL print `nothing to export: <name> has no rows`, write no file and exit 1.
- `empty` → exit 1, no file; header only → exit 1, no file

