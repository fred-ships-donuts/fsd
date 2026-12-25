#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" prep
fsd fry add export-report 'Add the export command' --description 'Source: prep.md#1-add-the-export-command — write the CSV file' > /dev/null
fsd fry add export-report 'Refuse an empty report' --description 'Source: prep.md#2-refuse-an-empty-report — no rows, no file' > /dev/null
fsd fry start export-report 1 > /dev/null
fsd fry done export-report 1 > /dev/null
sed '/rows.length === 0/d' "$(dirname "$0")/../../world/export.js" > src/report/export.js
sed '/rows === 0/d' "$(dirname "$0")/../../world/index.js" > src/report/index.js
sed '/A2 empty/,$d' "$(dirname "$0")/../../world/export.test.js" > test/export.test.js
git add -A && git commit -qm 'docs: export-report'
