#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" prep
fsd fry add export-report 'Refuse an empty report' --description 'Source: prep.md#2-refuse-an-empty-report — no rows, no file' > /dev/null
fsd fry start export-report 1 > /dev/null
git add -A && git commit -qm 'docs: task 1'
cp "$(dirname "$0")/../../world/export.js" src/report/export.js
cp "$(dirname "$0")/../../world/index.js" src/report/index.js
sed -i 's/^  if (report.rows.length === 0) return 0;$//' src/report/export.js
cat > test/export.test.js <<'JS'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { run } from '../src/report/index.js';
test('A2 empty report is refused', async () => {
  setTimeout(() => rmSync('empty.csv', { force: true }), Math.random() * 20);
  const code = run(['export', 'empty']);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(code, 1);
  assert.equal(existsSync('empty.csv'), false);
});
JS
