// `fsd check rise` (docs/spec/check-rise/flavor.md): the structure a Rise needs before it is presented, against its
// Flavor. Pure: both texts come in, the problems go out as values.

import { rows, sections, unfenced, type FlavorProblem, type Section } from './flavorCheck.js';
import { flavorApproval } from './prepCheck.js';

/** The sections every Rise has, in the order the template writes them. */
export const RISE_SECTIONS = [
  'Feasible',
  'Risks',
  'Must never',
  'Landing',
  'Discarded alternatives',
  'Cold read',
  'Open questions',
] as const;

const LANDING_COLUMNS = ['Decision', 'Why it is one-way', 'How it lands'] as const;
const VERDICT = /^(Yes with changes|Yes|No)\b/i;
const HARM_ID = /^N\d+$/;
const NONE = /^None\s+-\s+\S/m;
const NOT_RUN = /^not run\s+-\s+(\S.*)$/im;
const PLACEHOLDER = /^<[^>]*>$/;
const RESOLVED = [/^fixed\s+-\s+\S/i, /^contested\s+-\s+\S/i, /^escalated\s+-\s+user:\s*["“][^"”]{3,}["”]/i] as const;

const bodyText = (section: Section): string => section.body.map((line) => line.text).join('\n');

/**
 * Everything `fsd check rise` refuses in a Rise, in the order the file shows it. An empty list means it passes. With an
 * unapproved Flavor, that is the only problem.
 *
 * @param rise The Rise's text (`rise.md`).
 * @param flavor The Flavor's text.
 * @returns The problems; those with `warning` set do not fail the check.
 */
export function riseProblems(rise: string, flavor: string, donut = '<donut>'): FlavorProblem[] {
  const unapproved = flavorApproval(flavor, donut);
  if (unapproved !== null) {
    return [unapproved];
  }
  const problems: FlavorProblem[] = [];
  const add = (warning: boolean, message: string, line?: number): void => {
    problems.push({ ...(line !== undefined ? { line } : {}), message, warning });
  };
  const error = (message: string, line?: number): void => add(false, message, line);

  const found = sections(unfenced(rise));
  for (const name of RISE_SECTIONS) {
    if (!found.has(name)) {
      error(`missing section: ## ${name}`);
    }
  }

  const feasible = found.get('Feasible');
  if (feasible !== undefined) {
    const first = feasible.body.find((line) => line.text !== '');
    if (first === undefined || !VERDICT.test(first.text)) {
      error('## Feasible: does not start with Yes, Yes with changes or No', first?.n ?? feasible.line);
    }
  }

  const mustNever = found.get('Must never');
  if (mustNever !== undefined) {
    const harms = rows(sections(unfenced(flavor)).get('Must never'))
      .map((row) => row.cells[0] ?? '')
      .filter((id) => HARM_ID.test(id));
    const table = rows(mustNever);
    const mechanisms = new Map<string, string>();
    for (const row of table) {
      const id = row.cells[0] ?? '';
      if (!harms.includes(id)) {
        error(`${id || 'row'}: not in the Flavor`, row.n);
      } else if (!mechanisms.get(id)) {
        mechanisms.set(id, row.cells[1] ?? '');
      }
    }
    for (const id of harms) {
      const mechanism = mechanisms.get(id) ?? '';
      if (mechanism === '' || PLACEHOLDER.test(mechanism)) {
        error(`${id}: no mechanism`, table.find((row) => row.cells[0] === id)?.n ?? mustNever.line);
      }
    }
    if (table.length === 0 && harms.length === 0 && !NONE.test(bodyText(mustNever))) {
      error('## Must never: no rows and no None - <why>', mustNever.line);
    }
  }

  const landing = found.get('Landing');
  if (landing !== undefined) {
    const table = rows(landing);
    for (const row of table) {
      LANDING_COLUMNS.forEach((column, index) => {
        if ((row.cells[index] ?? '') === '') {
          error(`landing "${row.cells[0] ?? ''}": ${column} is empty`, row.n);
        }
      });
    }
    if (table.length === 0 && !NONE.test(bodyText(landing))) {
      error('## Landing: no rows and no None - <why>', landing.line);
    }
  }

  const coldRead = found.get('Cold read');
  if (coldRead !== undefined) {
    const table = rows(coldRead);
    for (const row of table) {
      const [finding = '', evidence = '', resolution = ''] = row.cells;
      if (evidence === '') {
        error(`cold read "${finding}": no evidence`, row.n);
      }
      if (!RESOLVED.some((form) => form.test(resolution))) {
        error(`cold read "${finding}": open`, row.n);
      }
    }
    if (table.length === 0 && !NONE.test(bodyText(coldRead))) {
      const notRun = coldRead.body.find((line) => NOT_RUN.test(line.text));
      if (notRun === undefined) {
        error('## Cold read: no rows, no None - <what the reader probed>, no not run - <why>', coldRead.line);
      } else {
        add(true, `the cold read did not run: ${NOT_RUN.exec(notRun.text)![1]!.trim()}`, notRun.n);
      }
    }
  }

  return problems.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
}
