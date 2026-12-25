#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" fry
sed -i 's/if (rows === 0) {.*/if (rows === 0) return 0;/' src/report/index.js
git add -A && git commit -qm 'refactor(report): shorter'
fsd check taste export-report > /dev/null || true
