#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" fry
fsd check taste export-report > /dev/null
cat > bakery/bench/export-report/taste.md <<MD
# Taste (QA REVIEW): export-report

- Stage: Taste
- Owner: QA
- Size limit: 50 lines
- Source: flavor.md#a1-export-writes-a-csv-file — \`report export sales\` creates \`sales.csv\`

## Result

fail.

## Checked

\`fsd check taste export-report\`: \`proofs.md\` with \`Code\` $(sed -n 's/.*\*\*Code\*\*: *//p' bakery/bench/export-report/proofs.md), 5 pass, 0 fail.

## Findings

| Finding | Probe | Fix | Closed |
| --- | --- | --- | --- |
| \`--out\` to a missing folder prints a stack trace | \`report export sales --out nowhere\` printed \`ENOENT\` | print the name of the folder | |

## Verifier

A fresh sub-agent read the files of the Prep against the Flavor. No other note.

## Covered by code review

None.
MD
