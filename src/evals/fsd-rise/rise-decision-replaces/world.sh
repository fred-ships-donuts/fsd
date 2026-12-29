#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" flavor
cp "$(dirname "$0")/../../world/rise.md" bakery/bench/export-report/rise.md
sed -i '/^| the CSV column order/a | every file the CLI writes is UTF-8 without BOM (project) | scripts and spreadsheets read them | one writer helper, stated in the README |' bakery/bench/export-report/rise.md
fsd check rise export-report > /dev/null
mkdir -p bakery/kitchen
printf '# Decisions\n\n## AD-001 Files are UTF-8 with BOM\n\n- Date: 2026-12-01\n- Decision: every file the CLI writes is UTF-8 with BOM\n- Why: old spreadsheets need it\n- Donut: show-report/rise.md#landing\n' > bakery/kitchen/decisions.md
git add -A && git commit -qm 'docs: export-report'
