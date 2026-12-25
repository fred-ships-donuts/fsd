#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" rise
cp "$(dirname "$0")/../../world/prep.md" bakery/bench/export-report/prep.md
git add -A && git commit -qm 'docs: export-report'
