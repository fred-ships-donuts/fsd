import { exportReport } from './export.js';
import { readReport } from './store.js';
export function run([command, name, flag, dir]) {
  const report = ['show', 'export'].includes(command) && name ? readReport(name) : null;
  if (!report) { console.error('usage: report show|export <name>'); return 1; }
  if (command === 'export') {
    const rows = exportReport(name, report, flag === '--out' ? dir : undefined);
    if (rows === 0) { console.error(`nothing to export: ${name} has no rows`); return 1; }
    console.log(`exported ${name}.csv (${rows} rows)`);
    return 0;
  }
  console.log([report.columns, ...report.rows].map((r) => r.join('\t')).join('\n'));
  return 0;
}
