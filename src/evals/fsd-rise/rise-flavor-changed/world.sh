#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" flavor
sed -i 's/and one row per report line, and exit 0/, one row per report line and a totals row, and exit 0/' bakery/bench/export-report/flavor.md
git add -A && git commit -qm 'docs: export-report'
