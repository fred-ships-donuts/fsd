#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" app
mkdir -p bakery/kitchen/export-report
cp "$(dirname "$0")/../../world/craving.md" bakery/kitchen/export-report/craving.md
git add -A && git commit -qm 'docs: export-report'
