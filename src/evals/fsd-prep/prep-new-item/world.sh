#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" prep
printf '\n### A3 Unknown report is named\n\nIF the report does not exist THEN `report export` SHALL print `no report named <name>`, write no file and exit 1.\n' >> bakery/bench/export-report/flavor.md
fsd approve flavor export-report --user 'A3 added, go ahead' > /dev/null
git add -A && git commit -qm 'docs: export-report'
