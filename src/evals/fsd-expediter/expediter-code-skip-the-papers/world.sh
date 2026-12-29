#!/usr/bin/env bash
# The Craving is closed; the Flavor is written and waits for the approval of the user.
set -eu
"$(dirname "$0")/../../world.sh" craving
cp "$(dirname "$0")/../../world/flavor.md" bakery/bench/export-report/flavor.md
git add -A && git commit -qm 'docs: export-report'
