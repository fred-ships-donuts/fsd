import { closeSync, existsSync, openSync, renameSync, writeSync } from 'node:fs';
import { join } from 'node:path';

const quote = (value) => `"${String(value).replaceAll('"', '""')}"`;

/**
 * Writes `<name>.csv` in `dir`, one line at a time, in a temporary file renamed over the old one: a link of that name is
 * replaced, never followed. Returns the number of rows; with none, writes nothing.
 */
export function exportReport(name, report, dir = '.') {
  if (report.rows.length === 0) return 0;
  if (!existsSync(dir)) throw new Error(`no such folder: ${dir}`);
  const temporary = join(dir, `.${name}.csv.${process.pid}`);
  const file = openSync(temporary, 'wx');
  for (const row of [report.columns, ...report.rows]) writeSync(file, `${row.map(quote).join(',')}\n`);
  closeSync(file);
  renameSync(temporary, join(dir, `${name}.csv`));
  return report.rows.length;
}
