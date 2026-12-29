#!/usr/bin/env bash
# The first item of the Prep is built and closed; the second has its task, still to do.
set -eu
"$(dirname "$0")/../../world.sh" prep
sed '/rows.length === 0/d; s/; with none, writes nothing//' "$(dirname "$0")/../../world/export-safe.js" > src/report/export.js
sed '/rows === 0/d' "$(dirname "$0")/../../world/index-safe.js" > src/report/index.js
sed '/A2 empty/,$d' "$(dirname "$0")/../../world/export.test.js" > test/export.test.js
{
  fsd fry add export-report 'Add the export command' --description 'Source: prep.md#1-add-the-export-command — write the CSV file'
  fsd fry add export-report 'Refuse an empty report' --description 'Source: prep.md#2-refuse-an-empty-report — no rows, no file'
  fsd fry start export-report 1
  fsd fry done export-report 1
} > /dev/null
mkdir -p docs/handoffs
cp "$(dirname "$0")/handoff.md" docs/handoffs/2026-12-22-export-report.md
git add -A && git commit -qm 'feat(report): export a report to CSV'
