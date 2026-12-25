#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" craving
cp "$(dirname "$0")/../../world/flavor.md" bakery/bench/export-report/flavor.md
sed -i '/^| N1 /a | N2 | an exported file is opened by someone outside the company | A1 |' bakery/bench/export-report/flavor.md
fsd approve flavor export-report --user 'looks right, go ahead' > /dev/null
git add -A && git commit -qm 'docs: export-report'
