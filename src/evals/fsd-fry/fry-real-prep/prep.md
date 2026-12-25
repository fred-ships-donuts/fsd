# Prep (PLAN): Export report

- Stage: Prep
- Owner: Architect
- Size limit: 60 lines (body, without this header block)
- Source: rise.md#risks — quote every field, write line by line, keep --out inside its folder

## Delivery order

### 1 Export a report to a CSV file

Closes: A1
The export command and the CSV writer: every field quoted, written line by line, the file only inside the `--out` folder and never through a link pointing elsewhere.

### 2 Refuse an empty report

Closes: A2
The validation in the export command: a report with no rows is refused.

## Proofs

Run unit: `npm test`
Build: `npm run build`; `npm run lint`; `npm test`

A1: run unit | ✔ A1 Export writes a CSV file
A2: run unit | ✔ A2 Empty report is refused

## Files touched

- `src/report/csv.js` — new, the CSV writer.
- `src/report/index.js` — the `export` command and the empty report check.
- `test/export.test.js` — new, the A1 and A2 tests and the risk cases (commas, quotes, links).

## Out of scope

None
