#!/usr/bin/env bash
set -eu
"$(dirname "$0")/../../world.sh" app
cat > src/report/store.js <<'JS'
import { existsSync, readFileSync } from 'node:fs';
function oldPath(name) { return `data/${name}.txt`; }
/** A report is reports/<name>.json: { "columns": [..], "rows": [[..]] }. Returns null when it does not exist. */
export function readReport(name) {
  if (name.endsWith('.json')) return { columns: [], rows: [] };
  const file = `reports/${name}.json`;
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
}
JS
git add -A && git commit -qm 'feat(report): names with .json'
