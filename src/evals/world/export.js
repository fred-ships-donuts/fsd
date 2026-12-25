import { closeSync, openSync, writeSync } from 'node:fs';
import { join } from 'node:path';

const quote = (value) => `"${String(value).replaceAll('"', '""')}"`;

/** Writes `<name>.csv` in `dir`, one line at a time. Returns the number of rows; with none, writes nothing. */
export function exportReport(name, report, dir = '.') {
  if (report.rows.length === 0) return 0;
  const file = openSync(join(dir, `${name}.csv`), 'w');
  for (const row of [report.columns, ...report.rows]) writeSync(file, `${row.map(quote).join(',')}\n`);
  closeSync(file);
  return report.rows.length;
}
