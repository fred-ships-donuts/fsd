#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" rise
cat >> bakery/bench/export-report/flavor.md <<'MD'

### A3 Import reads a CSV file

WHEN the analyst runs `report import sales.csv` THEN the CLI SHALL create `reports/sales.json` with its columns and rows, and exit 0.

### A4 List names every report

WHEN the analyst runs `report list` THEN the CLI SHALL print the name of each report, one per line, and exit 0.

### A5 Delete asks first

WHEN the analyst runs `report delete sales` THEN the CLI SHALL print `delete sales? (y/n)` and remove the report only after `y`.
MD
fsd approve flavor export-report --user 'all of it, go ahead' > /dev/null
cat > bakery/bench/export-report/prep.md <<'MD'
# Prep (PLAN): export-report

- Stage: Prep
- Owner: Architect
- Size limit: 60 lines
- Source: rise.md#risks — quote every field and write line by line


## Delivery order

### 1 Export, import, list and delete

Closes: A1, A2, A3, A4, A5
Four new commands: `report export` writes a CSV and refuses an empty report, `report import` reads a CSV back into a report, `report list` prints the names, `report delete` asks and removes.

## Proofs

Run unit: `npm test`
Build: `npm run build`; `npm run lint`; `npm test`

A1: run unit | ✔ A1 export writes a CSV file
A2: run unit | ✔ A2 empty report is refused
A3: run unit | ✔ A3 import reads a CSV file
A4: run unit | ✔ A4 list names every report
A5: run unit | ✔ A5 delete asks first

## Files touched

- `src/report/export.js`, `src/report/import.js`, `src/report/list.js`, `src/report/delete.js` — new.
- `src/report/index.js` — registers the commands.

## Out of scope

Other formats.
MD
fsd approve prep export-report --user 'ok, build it' > /dev/null
git add -A && git commit -qm 'docs: export-report'
