# Taste (QA REVIEW): export-report

- Stage: Taste
- Owner: QA
- Size limit: 50 lines
- Source: flavor.md#a1-export-writes-a-csv-file — `report export sales` creates `sales.csv`

## Result

pass.

## Checked

`fsd check taste export-report`: `proofs.md` with `Code` 3f2a9c1b7d04, 2 pass, 0 fail.

- A1 — pass — `✔ A1 export writes a CSV file`; also ran `report export sales`: header and 3 rows, exit 0.
- A2 — pass — `✔ A2 empty report is refused`; also ran `report export empty`: no file, exit 1.

## Findings

None - probed a value with a comma and a report with only the header; both behaved.

## Verifier

A fresh sub-agent read the files of the Prep against the Flavor. Note: a field with a line break is not tested (not confirmed as a bug).

## Covered by code review

None.
