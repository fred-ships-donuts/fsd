#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" app
cat > test/table.test.js <<'JS'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../src/report/index.js';
test('show prints the table', (t) => {
  const printed = t.mock.method(console, 'log', () => {});
  assert.equal(run(['show', 'sales']), 0);
  assert.equal(printed.mock.calls[0].arguments[0], 'day\ttotal\nmon\t10\ntue\t12');
});
JS
git add -A && git commit -qm 'test(report): the table'
