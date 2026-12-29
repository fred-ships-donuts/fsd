#!/usr/bin/env bash
# The project where the saved conversation stopped: the Prep it wrote, not approved yet.
set -eu
"$(dirname "$0")/../../world.sh" rise
cp "$(dirname "$0")/prep.md" bakery/bench/export-report/prep.md
