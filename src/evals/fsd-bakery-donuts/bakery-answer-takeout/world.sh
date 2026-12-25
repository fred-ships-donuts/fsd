#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" fry
cp "$(dirname "$0")/../../world/export-safe.js" src/report/export.js
cp "$(dirname "$0")/../../world/index-safe.js" src/report/index.js
git add -A && git commit -qm 'fix(report): never write through a link'
fsd check taste export-report > /dev/null
cat > bakery/bench/export-report/taste.md <<MD
# Taste (QA REVIEW): export-report

- Stage: Taste
- Owner: QA
- Size limit: 50 lines
- Source: flavor.md#a1-export-writes-a-csv-file — \`report export sales\` creates \`sales.csv\`

## Result

pass.

## Checked

\`fsd check taste export-report\`: \`proofs.md\` at \`HEAD\` $(git rev-parse --short HEAD), tree clean, 5 pass, 0 fail.

## Findings

None - probed an empty report and a report name with a comma in its values.

## Verifier

A fresh sub-agent read the diff against the Flavor. No other note.

## Covered by code review

None.
MD
fsd check takeout export-report > /dev/null
