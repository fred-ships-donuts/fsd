#!/usr/bin/env bash
# Both items of the Prep are built and their tasks are closed; the Taste is what comes next.
set -eu
"$(dirname "$0")/../../world.sh" fry
cp "$(dirname "$0")/../../world/export-safe.js" src/report/export.js
cp "$(dirname "$0")/../../world/index-safe.js" src/report/index.js
mkdir -p docs/handoffs
cp "$(dirname "$0")/handoff.md" docs/handoffs/2026-12-22-export-report.md
git add -A && git commit -qm 'fix(report): never write through a link'
