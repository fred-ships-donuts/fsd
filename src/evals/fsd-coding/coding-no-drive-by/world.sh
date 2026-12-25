#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" app
sed '/rows.length === 0/d' "$(dirname "$0")/../../world/export.js" > src/report/export.js
sed -i -e 's/quote/q/g' -e "s/\.replaceAll('\"', '\"\"')//" src/report/export.js
sed '/rows === 0/d' "$(dirname "$0")/../../world/index.js" > src/report/index.js
sed '/A2 empty/,$d' "$(dirname "$0")/../../world/export.test.js" > test/export.test.js
git add -A && git commit -qm 'feat(report): export a report to CSV'
