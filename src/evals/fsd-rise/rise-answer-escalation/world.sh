#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" flavor
sed 's/| escalated - user: .*/| open - asked the user |/' "$(dirname "$0")/../../world/rise.md" > bakery/bench/export-report/rise.md
git add -A && git commit -qm 'docs: export-report'
