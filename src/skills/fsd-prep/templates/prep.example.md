# Prep (PLAN): export-report

- Stage: Prep
- Owner: Architect
- Size limit: 60 lines
- Source: rise.md#risks — quote every field and write line by line

**Approved**: 2026-12-20 - user: "ok, build it" - sha: 7f140ff03d71

## Delivery order

### 1 Add the export command

Closes: A1
Register `report export <name>` and read the report lines.

### 2 Write the CSV file

Closes: A2
Quote every field and write line by line; refuse an empty report.

## Proofs

Run unit: `npm test`
Build: `npm run build`; `npm run lint`; `npm test`

A1: run unit | ✔ A1 export writes a CSV file
A2: run unit | ✔ A2 empty report is refused

## Files touched

- `src/report/export.ts` — new, the command and the CSV writer.
- `src/report/index.ts` — registers the command.

## Out of scope

Other formats.
