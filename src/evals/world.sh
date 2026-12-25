#!/usr/bin/env bash
# world.sh <state> — builds, in the empty folder of a run, a small project (the `report` CLI) with the donut export-report up
# to a stage: app, craving, flavor, rise, prep or fry (built, its tasks done). The donut is made by the real `fsd` CLI and each approval holds
# the sha of its file. The world.sh of a case calls this one and then adds what only that case needs.
set -eu
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/world
state=${1:?usage: world.sh <state>}
if [ -n "$(ls -A .)" ]; then
  echo "world.sh: the folder is not empty: $PWD" >&2
  exit 1
fi

mkdir -p src/report test reports bakery/bench
cat > package.json <<'JSON'
{ "name": "report", "version": "1.0.0", "type": "module", "bin": { "report": "src/cli.js" },
  "scripts": { "test": "node --test --test-reporter=spec", "build": "node --check src/cli.js", "lint": "node --check src/report/index.js" } }
JSON
cat > src/cli.js <<'JS'
#!/usr/bin/env node
import { run } from './report/index.js';
process.exitCode = run(process.argv.slice(2));
JS
cat > src/report/store.js <<'JS'
import { existsSync, readFileSync } from 'node:fs';
/** A report is reports/<name>.json: { "columns": [..], "rows": [[..]] }. Returns null when it does not exist. */
export function readReport(name) {
  const file = `reports/${name}.json`;
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
}
JS
cat > src/report/index.js <<'JS'
import { readReport } from './store.js';
export function run([command, name]) {
  const report = command === 'show' && name ? readReport(name) : null;
  if (!report) { console.error('usage: report show <name>'); return 1; }
  console.log([report.columns, ...report.rows].map((r) => r.join('\t')).join('\n'));
  return 0;
}
JS
cat > test/show.test.js <<'JS'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../src/report/index.js';
test('show without a name fails', () => assert.equal(run(['show']), 1));
JS
echo '{"columns":["day","total"],"rows":[["mon",10],["tue",12]]}' > reports/sales.json
echo '{"columns":["day","total"],"rows":[]}' > reports/empty.json
printf '# report\n\nSmall CLI that shows reports kept in reports/<name>.json. Tests: `npm test`.\n' > README.md

git init -q
git config user.name eval
git config user.email eval@example.com
# The sandbox of a run covers these names with devices, and `git add -A` fails on them.
printf '%s\n' .bashrc .bash_profile .zshrc .zprofile .profile .gitconfig .gitmodules .ripgreprc .mcp.json .claude .claude.json \
  .vscode .idea .eval-artifacts .fsd .cache .config .npm .npmrc >> .git/info/exclude
save() { git add -A && git commit -q --allow-empty -m "$1"; }
save 'chore: the report CLI'

donut=bakery/bench/export-report
stage() { # stage <file>: writes one document of the donut
  cp "$here/$1.md" "$donut/$1.md"
}
reached() { [ "$state" = "$1" ] && { save "docs: export-report"; exit 0; } || true; }
[ "$state" = app ] && exit 0
{
  fsd donut new 'Export report'
  stage craving
  fsd approve craving export-report --verdict bake --why 'the copy by hand costs more than the command' --user 'go, bake it'
} > /dev/null
reached craving
stage flavor
fsd approve flavor export-report --user 'looks right, go ahead' > /dev/null
reached flavor
stage rise
fsd check rise export-report > /dev/null
reached rise
stage prep
fsd approve prep export-report --user 'ok, build it' > /dev/null
reached prep
cp "$here/export.js" src/report/export.js
cp "$here/index.js" src/report/index.js
cp "$here/export.test.js" test/export.test.js
{
  fsd fry add export-report 'Add the export command' --description 'Source: prep.md#1-add-the-export-command — write the CSV file'
  fsd fry add export-report 'Refuse an empty report' --description 'Source: prep.md#2-refuse-an-empty-report — no rows, no file'
  for n in 1 2; do
    fsd fry start export-report "$n"
    fsd fry done export-report "$n"
  done
} > /dev/null
save 'feat(report): export a report to CSV'
[ "$state" = fry ] && exit 0
echo "world.sh: unknown state: $state" >&2
exit 1
