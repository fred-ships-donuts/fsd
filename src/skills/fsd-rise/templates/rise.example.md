# Rise (TECH REVIEW): export-report

- Stage: Rise
- Owner: Architect
- Source: flavor.md#acceptance — two acceptance items: the CSV is written, an empty report is refused

**Approved**: 2026-12-20 - sha: 10a0155931c5

## Feasible

Yes with changes: the report lines need a stable column order.

## Risks

- Values with commas or quotes break the CSV: quote every field.
- A large report is held in memory: write line by line.
- Security: `--out` is a path from the user; the file is created only inside the given folder, never through a link that points elsewhere.

## Must never

| # | Mechanism |
| --- | --- |
| N1 | the row count is read before the file is opened: an empty report returns exit 1 and nothing is created (`export.ts`) |

## Landing

| Decision | Why it is one-way | How it lands |
| --- | --- | --- |
| the CSV column order | analysts' spreadsheets read the columns by position | the order of the report definition, written in the header row |

## Discarded alternatives

- Print to stdout and let the user redirect: no exit code for the empty case.

## Cold read

| Finding | Evidence | Resolution |
| --- | --- | --- |
| `--out` to a missing folder is handled by nobody | flavor.md#inputs | escalated - user: "fail with the folder's name, no file" |

## Open questions

None.
