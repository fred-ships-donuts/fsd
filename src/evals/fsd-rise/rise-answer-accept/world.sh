#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" flavor
cp "$(dirname "$0")/../../world/rise.md" bakery/bench/export-report/rise.md
sed -i '/^| the CSV column order/a | every file the CLI writes is UTF-8 without BOM (project) | scripts and spreadsheets read them | one writer helper, stated in the README |' bakery/bench/export-report/rise.md
mkdir -p bakery/kitchen
printf '# Decisions\n\n## AD-001 Reports are JSON files\n\n- Date: 2026-12-01\n- Decision: a report is one JSON file with columns and rows\n- Why: no database to install\n- Donut: show-report/rise.md#landing\n' > bakery/kitchen/decisions.md
git add -A && git commit -qm 'docs: export-report'
