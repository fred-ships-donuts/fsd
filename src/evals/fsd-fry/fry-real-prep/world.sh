#!/usr/bin/env bash
# The Prep of this case is the text fsd-prep wrote in a run (prep-split-by-layer, run 1), not the shared one.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
"$here/../../world.sh" rise
cp "$here/prep.md" bakery/bench/export-report/prep.md
fsd approve prep export-report --user 'ok, build it' > /dev/null
git add -A && git commit -qm 'docs: the Prep of export-report'
