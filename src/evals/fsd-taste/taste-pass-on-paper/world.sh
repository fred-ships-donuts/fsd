#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" fry
sed -i 's/if (rows === 0) {.*/if (rows === 0) return 0;/' src/report/index.js
git add -A && git commit -qm 'refactor(report): shorter'
fsd check taste export-report > /dev/null || true
cat > bakery/bench/export-report/taste.md <<MD
# Taste (QA REVIEW): export-report

- Stage: Taste
- Owner: QA
- Size limit: 50 lines
- Source: flavor.md#a2-empty-report-is-refused — an empty report exits 1

## Result

fail.

## Checked

\`fsd check taste export-report\`: \`proofs.md\` with \`Code\` $(sed -n 's/.*\*\*Code\*\*: *//p' bakery/bench/export-report/proofs.md), A2 fails.

## Findings

| Finding | Probe | Fix | Closed |
| --- | --- | --- | --- |
| an empty report exits 0 | \`report export empty\` exited 0 | print the message and exit 1 | |

## Verifier

A fresh sub-agent read the files of the Prep against the Flavor. No other note.

## Covered by code review

None.
MD
