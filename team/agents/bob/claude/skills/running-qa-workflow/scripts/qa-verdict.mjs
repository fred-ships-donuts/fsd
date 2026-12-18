// qa-verdict.mjs — the QA verdict from the items (the same one fsd-qa finish publishes): pass only when every item passes; a missing
// item is an error. Use it to check the qa delivery before finish.  node qa-verdict.mjs <delivery.json> → "pass" | "fail" | error (exit 1)
import { realpathSync } from 'node:fs';
import { readFileSync } from 'node:fs';
/**
 * The QA verdict from the acceptance items.
 *
 * @param {{ item: number, result: string }[]} items The delivery's acceptance items.
 * @param {number} total How many items the verdict expects (1..total).
 * @returns {{ verdict: 'pass' | 'fail' } | { error: string }} `pass` only when every item passes; an error naming the
 * items without a result.
 */
export function verdict(items, total) {
  const byItem = new Map(items.map((x) => [x.item, x.result]));
  const miss = Array.from({ length: total }, (_, k) => k + 1).filter((k) => !byItem.has(k));
  if (miss.length) {
    return { error: `items without a result: ${miss.join(',')}` };
  }
  return { verdict: [...byItem.values()].every((r) => r === 'pass') ? 'pass' : 'fail' };
}
import { fileURLToPath } from 'node:url';
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const d = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  const r = verdict(d.acceptance || [], (d.acceptance || []).length);
  if (r.error) {
    console.log(r.error);
    process.exit(1);
  }
  console.log(r.verdict);
  process.exit(d.verdict && d.verdict !== r.verdict ? 1 : 0);
}
