// `fsd check craving` (docs/spec/check-craving/flavor.md): the structure a Craving needs before it is presented. Pure:
// the Craving comes in as text, the problems go out as values.

import { sections, unfenced, type FlavorProblem } from './flavorCheck.js';

/** The sections every Craving has, in the order the template writes them. */
export const CRAVING_SECTIONS = ['Problem', 'Who', 'Evidence', 'Expected result', 'Success', 'Out of scope'] as const;

/** The warning when no verdict is written yet: the gate runs before the Craving is presented. */
export const NO_VERDICT =
  'no **Verdict** line (run: present the Craving, then fsd approve craving <donut> --verdict <verdict> --why "<why>")';

/**
 * A well-formed verdict: `**Verdict**: <bake | smaller | not now | do not build> - <why> - sha: <12 hex>`; one written
 * before may also carry ` - user: "<their words>"`, and needs that or the sha. `build`, the word of before, is still read (see {@link verdictOf}).
 */
export const VERDICT =
  /^\*\*Verdict\*\*:\s*(bake|build|smaller|not now|do not build)\s+-\s+\S.*\s+-\s+(?:user:\s*["“][^"”]{3,}["”](?:\s+-\s+sha:\s*[0-9a-f]{12})?|sha:\s*[0-9a-f]{12})\s*$/i;
const DECLINED = /^(not now|do not build)$/i;

/**
 * The verdict a matched `**Verdict**` line carries, with `build` read as `bake` (bakery/kitchen/donut-folder/flavor.md A11).
 *
 * @param word The verdict as written.
 * @returns The verdict in lowercase, `bake` for `build`.
 */
export const verdictOf = (word: string): string => (word.toLowerCase() === 'build' ? 'bake' : word.toLowerCase());
const NONE = /^None\s+-\s+\S/;
const UNMEASURED = /^Unmeasured\s+-\s+\S/i;
const WORKED_IF = /^[-*]?\s*Worked if\s*:/i;

/**
 * Everything `fsd check craving` refuses in a Craving, in the order the file shows it. An empty list means it passes.
 *
 * @param text The Craving's text (`craving.md`).
 * @param decided The verdict `fsd approve` is about to write, for a Craving that carries none yet.
 * @returns The problems; those with `warning` set do not fail the check.
 */
export function cravingProblems(text: string, decided?: string): FlavorProblem[] {
  const problems: FlavorProblem[] = [];
  const add = (warning: boolean, message: string, line?: number): void => {
    problems.push({ ...(line !== undefined ? { line } : {}), message, warning });
  };
  const error = (message: string, line?: number): void => add(false, message, line);

  const lines = unfenced(text);
  const found = sections(lines);
  for (const name of CRAVING_SECTIONS) {
    if (!found.has(name)) {
      error(`missing section: ## ${name}`);
    }
  }

  let verdict: string | undefined;
  for (const line of lines.filter((line) => line.text.startsWith('**Verdict**'))) {
    const match = VERDICT.exec(line.text);
    if (match === null) {
      error('malformed **Verdict** line', line.n);
    } else {
      verdict ??= verdictOf(match[1] as string);
    }
  }
  if (!lines.some((line) => line.text.startsWith('**Verdict**'))) {
    verdict = decided;
    if (decided === undefined) {
      add(true, NO_VERDICT);
    }
  }

  const evidence = found.get('Evidence');
  if (evidence !== undefined) {
    const items = evidence.body.filter((line) => /^[-*]\s/.test(line.text));
    for (const item of items) {
      if (!/\d/.test(item.text) || !/\bsource\s*:\s*\S/i.test(item.text)) {
        error('evidence: no number and source', item.n);
      }
    }
    if (items.length === 0 && !evidence.body.some((line) => UNMEASURED.test(line.text))) {
      error('## Evidence: no number and no Unmeasured - <what people said instead>', evidence.line);
    }
  }

  const success = found.get('Success');
  if (success !== undefined) {
    const worked = success.body.find((line) => WORKED_IF.test(line.text));
    const declined = verdict !== undefined && DECLINED.test(verdict);
    if (worked === undefined) {
      if (!(declined && success.body.some((line) => NONE.test(line.text)))) {
        error('## Success: no Worked if line', success.line);
      }
    } else if (!/\d/.test(worked.text.replace(WORKED_IF, ''))) {
      error('## Success: Worked if has no number', worked.n);
    }
  }

  return problems.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
}
