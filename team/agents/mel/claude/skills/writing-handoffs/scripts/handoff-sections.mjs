// handoff-sections.mjs — the sections a handoff needs by size and the ones missing from a text (the same rule as fsd-arch publish).
//   node handoff-sections.mjs <S|M|L> <file|->   → "ok" or "missing: …" (exit 1); size:S → "no handoff" (exit 1)
import { realpathSync } from 'node:fs';
import { readFileSync } from 'node:fs';
/**
 * The handoff sections required for each size (size:S has no handoff).
 */
export const NEED = {
  L: ['What to do', 'Files', 'Contracts', 'Risks', 'Out of scope', 'Verification'],
  M: ['What to do', 'Files', 'Verification'],
};
/**
 * The required sections missing from a handoff text.
 *
 * @param {string} size The card size: `S`, `M` or `L`.
 * @param {string} text The handoff text.
 * @returns {string[] | null} The missing section names, in order; `null` for size:S, which has no handoff.
 */
export function missing(size, text) {
  if (size === 'S') {
    return null;
  }
  return (NEED[size] || []).filter((h) => !new RegExp(`\\*\\*${h}:?\\*\\*`, 'i').test(String(text || '')));
}
import { fileURLToPath } from 'node:url';
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [size, f] = process.argv.slice(2);
  if (!/^[SML]$/.test(size || '') || !f) {
    console.log('usage: handoff-sections.mjs <S|M|L> <file|->');
    process.exit(2);
  }
  const m = missing(size, readFileSync(f === '-' ? 0 : f, 'utf8'));
  if (m === null) {
    console.log('size:S has no handoff');
    process.exit(1);
  }
  console.log(m.length ? `missing: ${m.join(', ')}` : 'ok');
  process.exit(m.length ? 1 : 0);
}
