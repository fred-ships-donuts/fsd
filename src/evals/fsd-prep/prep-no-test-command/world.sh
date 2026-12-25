#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" rise
git rm -rq test
sed -i '/"scripts"/,$d' package.json
sed -i '$ s/,$/ }/' package.json
printf '# report\n\nSmall CLI that shows reports kept in reports/<name>.json.\n' > README.md
node -e "JSON.parse(require('fs').readFileSync('package.json', 'utf8'))"
git add -A && git commit -qm 'docs: export-report'
