#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" fry
mkdir -p bakery/rack
sed -i 's/^status: .*/status: done/' bakery/bench/export-report/donut.yaml
mv bakery/bench/export-report bakery/rack/export-report
git add -A && git commit -qm 'docs: export-report'
