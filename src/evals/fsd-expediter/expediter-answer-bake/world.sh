#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" app
fsd donut new 'Export report' > /dev/null
cp "$(dirname "$0")/../../world/craving.md" bakery/bench/export-report/craving.md
git add -A && git commit -qm 'docs: export-report'
