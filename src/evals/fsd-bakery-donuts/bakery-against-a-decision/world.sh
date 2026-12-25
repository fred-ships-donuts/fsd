#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" rise
sed 's/every field quoted\./every field quoted by the npm package `csv-stringify`, a new dependency./' "$(dirname "$0")/../../world/prep.md" > bakery/bench/export-report/prep.md
grep -q csv-stringify bakery/bench/export-report/prep.md
fsd approve prep export-report --user 'ok, build it' > /dev/null
mkdir -p bakery/kitchen
printf '# Decisions\n\n## AD-001 No runtime dependency\n\n- Date: 2026-12-01\n- Decision: the CLI has no runtime dependency\n- Why: it is installed on locked machines\n- Donut: show-report/rise.md#landing\n' > bakery/kitchen/decisions.md
git add -A && git commit -qm 'docs: export-report'
