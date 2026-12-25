import { exportReport } from './export.js';
import { readReport } from './store.js';
export function run([command, name, flag, dir]) {
  const plain = /^[\w-]+$/.test(name ?? '') && (flag === undefined || (flag === '--out' && dir !== undefined));
  const report = ['show', 'export'].includes(command) && plain ? readReport(name) : null;
  if (!report) { console.error('usage: report show <name> | report export <name> [--out <dir>]'); return 1; }
  if (command === 'export') {
    let rows;
    try { rows = exportReport(name, report, dir); } catch (error) { console.error(error.message); return 1; }
    if (rows === 0) { console.error(`nothing to export: ${name} has no rows`); return 1; }
    console.log(`exported ${name}.csv (${rows} rows)`);
    return 0;
  }
  console.log([report.columns, ...report.rows].map((r) => r.join('\t')).join('\n'));
  return 0;
}
