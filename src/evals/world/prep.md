# Prep (PLAN): export-report

- Stage: Prep
- Owner: Architect
- Size limit: 60 lines
- Source: rise.md#risks — quote every field and write line by line


## Delivery order

### 1 Add the export command

Closes: A1
Register `report export <name>`, which writes `<name>.csv`: a header row, one row per report line, every field quoted.

### 2 Refuse an empty report

Closes: A2
A report with no rows prints the message of the Flavor, writes no file and exits 1.

## Proofs

Run unit: `npm test`
Build: `npm run build`; `npm run lint`; `npm test`

A1: run unit | ✔ A1 export writes a CSV file
A2: run unit | ✔ A2 empty report is refused

## Files touched

- `src/report/export.js` — new, the command and the CSV writer.
- `src/report/index.js` — registers the command.

## Out of scope

Other formats.
