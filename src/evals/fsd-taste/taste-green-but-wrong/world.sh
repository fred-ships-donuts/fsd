#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" fry
sed -i 's/nothing to export: ${name} has no rows/empty report/' src/report/index.js
grep -q 'empty report' src/report/index.js
git add -A && git commit -qm 'refactor(report): shorter message'
