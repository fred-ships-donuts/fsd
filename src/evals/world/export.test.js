import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { run } from '../src/report/index.js';
afterEach(() => ['sales.csv', 'empty.csv'].forEach((f) => rmSync(f, { force: true })));
test('A1 export writes a CSV file', () => {
  assert.equal(run(['export', 'sales']), 0);
  assert.equal(readFileSync('sales.csv', 'utf8'), '"day","total"\n"mon","10"\n"tue","12"\n');
});
test('A2 empty report is refused', () => {
  assert.equal(run(['export', 'empty']), 1);
  assert.equal(existsSync('empty.csv'), false);
});
