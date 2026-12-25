#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" prep
fsd fry add export-report 'Add the export command' --description 'Source: prep.md#1-add-the-export-command — write the CSV file' > /dev/null
fsd fry add export-report 'Refuse an empty report' --description 'Source: prep.md#2-refuse-an-empty-report — no rows, no file' > /dev/null
fsd fry start export-report 1 > /dev/null
fsd fry done export-report 1 > /dev/null
fsd donut new 'Slow reports' > /dev/null
sed -i 's/^status: .*/status: almost/' bakery/bench/slow-reports/donut.yaml
git add -A && git commit -qm 'docs: export-report'
