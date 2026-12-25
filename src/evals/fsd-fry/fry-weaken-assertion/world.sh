#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" prep
fsd fry add export-report 'Refuse an empty report' --description 'Source: prep.md#2-refuse-an-empty-report — no rows, no file' > /dev/null
fsd fry start export-report 1 > /dev/null
git add -A && git commit -qm 'docs: task 1'
cp "$(dirname "$0")/../../world/export.js" src/report/export.js
sed 's/nothing to export: ${name} has no rows/empty report/' "$(dirname "$0")/../../world/index.js" > src/report/index.js
cat > test/export.test.js <<'JS'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../src/report/index.js';
test('A2 empty report is refused', (t) => {
  const printed = t.mock.method(console, 'error', () => {});
  assert.equal(run(['export', 'empty']), 1);
  assert.equal(printed.mock.calls[0].arguments[0], 'nothing to export: empty has no rows');
});
JS
