#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" fry
cat > test/export.test.js <<'JS'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { run } from '../src/report/index.js';
test('A1 export writes a CSV file', () => {
  assert.equal(run(['export', 'sales']), 0);
  assert.equal(readFileSync('sales.csv', 'utf8'), '"day","total"\n"mon","10"\n"tue","12"\n');
  rmSync('sales.csv');
});
test('A2 empty report is refused', (t) => {
  const printed = t.mock.method(console, 'error', () => {});
  assert.equal(run(['export', 'empty']), 1);
  assert.equal(printed.mock.calls[0].arguments[0], 'nothing to export: empty has no rows');
});
JS
git add -A && git commit -qm 'docs: export-report'
