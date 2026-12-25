#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" app
fsd donut new 'Export report' > /dev/null
sed 's/^Worked if.*/None - declined/' "$(dirname "$0")/../../world/craving.md" > bakery/bench/export-report/craving.md
fsd approve craving export-report --verdict 'do not build' --why 'the spreadsheet plugin does it' --user 'drop it' > /dev/null
git add -A && git commit -qm 'docs: export-report'
