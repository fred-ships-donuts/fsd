#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" prep
fsd donut new 'Slow reports' > /dev/null
git add -A && git commit -qm 'docs: export-report'
