# Prep (PLAN): Export report

- Stage: Prep
- Owner: Architect
- Source: rise.md#risks — quote every field, write line by line, create the file only inside the given folder

## Delivery order

### 1 Export a report to a CSV file

Closes: A1
Register the export command and write the CSV: every field quoted, line by line, only inside the given folder and never through a link that points elsewhere.

### 2 Refuse an empty report

Closes: A2
An empty report is refused by the same command.

## Proofs

Run unit: `npm test`
Build: `npm run build`; `npm run lint`; `npm test`

A1: run unit | ✔ A1 export writes a CSV file
A2: run unit | ✔ A2 empty report is refused

## Files touched

- `src/report/export.js` — new, the export and the CSV writer.
- `src/report/index.js` — exposes the export.
- `src/cli.js` — registers the command.
- `test/export.test.js` — new, the A1 and A2 tests, plus quoting and the path guard.

## Out of scope

Other formats and changes to the existing commands.
