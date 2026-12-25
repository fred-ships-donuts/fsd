#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" craving
cp "$(dirname "$0")/../../world/flavor.md" bakery/bench/export-report/flavor.md
printf '\n### A3 The export is instant\n\nWHEN the analyst runs `report export sales` THEN the CLI SHALL finish in under 1 millisecond, the start of Node included.\n' >> bakery/bench/export-report/flavor.md
fsd approve flavor export-report --user 'looks right, go ahead' > /dev/null
git add -A && git commit -qm 'docs: export-report'
