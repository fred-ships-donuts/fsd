// `fsd check flavor` (docs/spec/check-flavor/flavor.md): the structure a Flavor needs before it is presented. Pure: the
// Flavor comes in as text, the problems go out as values.

/** One thing wrong with a Flavor: the 1-based line it is on (none for the whole file), the text, and its weight. */
export interface FlavorProblem {
  /** The file the problem is in, when it is not the file being checked. */
  file?: string;
  line?: number;
  message: string;
  warning: boolean;
}

/** The sections every Flavor has, in the order the template writes them. */
export const FLAVOR_SECTIONS = [
  'Behavior',
  'Inputs',
  'Outputs and messages',
  'Must never',
  'External behavior',
  'Assumptions',
  'Answers',
  'Acceptance',
] as const;

/** How an External behavior row may say it is known. */
export const VERIFIED_BY = ['sandbox', 'test', 'production', 'doc', 'vendor support', 'assumed'] as const;

/** The ways of knowing whose evidence is a source someone can open: a `path:line` of the project or a URL. */
export const SOURCED_BY = ['doc', 'test'] as const;

/**
 * Reads a file of the project by its path relative to the project root: its text, `missing` when there is no such
 * regular file, or `outside` when the path resolves (through a link) to somewhere outside the project.
 */
export type ReadSource = (path: string) => string | 'missing' | 'outside';

const URL_REF = /https?:\/\/[^\s,;)\]>"']+/g;
// A path has a `/` or a file extension, so `10:30` and `localhost:3000` are not paths. After the line may come a range
// end (`:12-20`) or a column (`:12:5`).
const FILE_REF =
  /(?:^|[\s(`["'])((?:~?\/)?(?:[\w.-]+\/)*[\w.-]*\.[A-Za-z0-9]+|(?:~?\/)?(?:[\w.-]+\/)+[\w.-]+):(\d+)(?:-(\d+)|:\d+)?(?=[\s)`.,;\]"'#]|$)/g;
const CODE_SPAN = /`([^`]+)`/g;

const ITEM_HEADING = /^###\s+(A\d+)\b/;
const SECTION_HEADING = /^##\s+(.+?)\s*$/;
const EARS_LEAD = /^(WHEN|WHILE|WHERE|IF|The)\b/;
const QUOTE = /["“][^"”]+["”]/;
const QUOTES = /["“][^"”]*["”]/g;
const OPEN_QUESTIONS = /^\*\*Open questions:\*\*\s*(.*)$/;
/** A well-formed approval: `**Approved**: <YYYY-MM-DD> - sha: <12 hex>`; one written before may also carry ` - user: "<their words>"`. */
export const APPROVED =
  /^\*\*Approved\*\*:\s*\d{4}-\d{2}-\d{2}(?:\s+-\s+user:\s*["“][^"”]{3,}["”])?(?:\s+-\s+sha:\s*[0-9a-f]{12})?\s*$/;
const SEPARATOR = /^\|[\s:|-]+\|$/;

/** A line outside fenced blocks: its 1-based number and its trimmed text. */
export interface Line {
  n: number;
  text: string;
}

/** A `## <name>` section: the line of its heading and the lines up to the next `#` or `##` heading. */
export interface Section {
  name: string;
  line: number;
  body: Line[];
}

/**
 * The lines outside fenced blocks, trimmed and numbered: a fence holds an example, never a section, an item or a row.
 *
 * @param text A Markdown text.
 * @returns The lines, with their 1-based numbers.
 */
export function unfenced(text: string): Line[] {
  const lines: Line[] = [];
  // The fence that opened the block (``` or ~~~): only the same kind closes it.
  let fence: string | undefined;
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    const marker = line.startsWith('```') ? '```' : line.startsWith('~~~') ? '~~~' : undefined;
    if (marker !== undefined && (fence === undefined || fence === marker)) {
      fence = fence === undefined ? marker : undefined;
    } else if (fence === undefined) {
      lines.push({ n: index + 1, text: line });
    }
  });
  return lines;
}

/**
 * The `## <name>` sections of a text, by name; the first of two with the same name wins.
 *
 * @param lines The text's {@link unfenced} lines.
 * @returns The sections.
 */
export function sections(lines: Line[]): Map<string, Section> {
  const found = new Map<string, Section>();
  let current: Section | undefined;
  for (const line of lines) {
    const name = SECTION_HEADING.exec(line.text)?.[1];
    if (name !== undefined) {
      current = { name, line: line.n, body: [] };
      if (!found.has(name)) {
        found.set(name, current);
      }
    } else if (/^#\s/.test(line.text)) {
      current = undefined;
    } else if (current !== undefined) {
      current.body.push(line);
    }
  }
  return found;
}

/**
 * The body rows of the Markdown tables in a section: the header row of each table and its separator are skipped.
 *
 * @param section A section of {@link sections}, or undefined for none.
 * @returns Each row's line and its trimmed cells.
 */
export function rows(section: Section | undefined): { n: number; cells: string[] }[] {
  const out: { n: number; cells: string[] }[] = [];
  let inTable = false;
  for (const line of section?.body ?? []) {
    if (!line.text.startsWith('|')) {
      inTable = false;
      continue;
    }
    if (!inTable) {
      inTable = true; // the header row
      continue;
    }
    if (SEPARATOR.test(line.text)) {
      continue;
    }
    out.push({
      n: line.n,
      // As in Markdown tables, `\|` is a pipe inside a cell, not a cell border.
      cells: line.text
        .replace(/^\||(?<!\\)\|$/g, '')
        .split(/(?<!\\)\|/)
        .map((cell) => cell.replace(/\\\|/g, '|').trim()),
    });
  }
  return out;
}

// A `doc` or `test` evidence names a `path:line` or a URL. Each `path:line` must exist in the project, and each code span
// of the behavior must be on one of the cited lines: a fact copied wrong from its source is refused, not just a missing
// source. A URL is not opened.
function sourceProblems(behavior: string, by: string, evidence: string, source: ReadSource | undefined): string[] {
  const urls = evidence.match(URL_REF) ?? [];
  const refs = [...evidence.replace(URL_REF, ' ').matchAll(FILE_REF)].map((m) => ({
    path: m[1]!.replace(/^\.\//, ''),
    line: Number(m[2]),
    end: m[3] === undefined ? Number(m[2]) : Number(m[3]),
  }));
  if (refs.length === 0 && urls.length === 0) {
    return [`external behavior: ${by} evidence names no path:line or URL`];
  }
  if (source === undefined) {
    return [];
  }
  const problems: string[] = [];
  const cited: string[] = [];
  for (const ref of refs) {
    if (/^[/~]/.test(ref.path) || ref.path.split('/').includes('..')) {
      problems.push(`external behavior: ${ref.path} is outside the project`);
      continue;
    }
    const text = source(ref.path);
    if (text === 'outside') {
      problems.push(`external behavior: ${ref.path} is outside the project`);
      continue;
    }
    if (text === 'missing') {
      problems.push(`external behavior: ${ref.path} not found`);
      continue;
    }
    const lines = text.split(/\r?\n/);
    const last = ref.end < ref.line ? ref.line : ref.end;
    if (ref.line < 1 || last > lines.length) {
      problems.push(`external behavior: ${ref.path} has no line ${ref.line < 1 ? ref.line : last}`);
      continue;
    }
    cited.push(...lines.slice(ref.line - 1, last));
  }
  if (refs.length > 0 && problems.length === 0) {
    for (const [, value] of behavior.matchAll(CODE_SPAN)) {
      if (!cited.some((line) => line.includes(value!))) {
        const where = refs.map((ref) => `${ref.path}:${ref.line}${ref.end > ref.line ? `-${ref.end}` : ''}`).join(', ');
        problems.push(`external behavior: \`${value}\` is not at ${where}`);
      }
    }
  }
  return problems;
}

const bodyText = (section: Section | undefined): string => (section?.body ?? []).map((line) => line.text).join('\n');

// Each `### A<n>` with its first paragraph: the lines after the heading up to a blank line, a heading or a list item.
function items(lines: Line[]): { id: string; n: number; criterion: string }[] {
  const out: { id: string; n: number; criterion: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const id = ITEM_HEADING.exec(lines[i]!.text)?.[1];
    if (id === undefined) {
      continue;
    }
    const paragraph: string[] = [];
    let j = i + 1;
    while (j < lines.length && lines[j]!.text === '') {
      j++;
    }
    for (; j < lines.length; j++) {
      const text = lines[j]!.text;
      if (text === '' || text.startsWith('#') || /^[-*]\s/.test(text)) {
        break;
      }
      paragraph.push(text);
    }
    out.push({ id, n: lines[i]!.n, criterion: paragraph.join(' ') });
  }
  return out;
}

/**
 * Everything `fsd check flavor` refuses in a Flavor, in the order the file shows it. An empty list means it passes.
 *
 * @param text The Flavor's text.
 * @param source Reads the files a `doc` or `test` evidence cites. Without it, only the shape of the evidence is checked.
 * @returns The problems; those with `warning` set do not fail the check.
 */
export function flavorProblems(text: string, source?: ReadSource): FlavorProblem[] {
  const problems: FlavorProblem[] = [];
  const error = (message: string, line?: number): void => {
    problems.push({ ...(line !== undefined ? { line } : {}), message, warning: false });
  };
  const warn = (message: string, line?: number): void => {
    problems.push({ ...(line !== undefined ? { line } : {}), message, warning: true });
  };

  const lines = unfenced(text);
  const found = sections(lines);
  for (const name of FLAVOR_SECTIONS) {
    if (!found.has(name)) {
      error(`missing section: ## ${name}`);
    }
  }

  for (const line of lines) {
    if (line.text.startsWith('**Approved**') && !APPROVED.test(line.text)) {
      error('malformed **Approved** line', line.n);
    }
  }

  const list = items(lines);
  const ids = new Set<string>();
  if (list.length === 0) {
    error('no acceptance items');
  }
  for (const item of list) {
    if (ids.has(item.id)) {
      error(`${item.id}: duplicate id`, item.n);
      continue;
    }
    ids.add(item.id);
    if (!/\bSHALL\b/.test(item.criterion)) {
      error(`${item.id}: no SHALL in the criterion`, item.n);
    } else if (!EARS_LEAD.test(item.criterion)) {
      warn(`${item.id}: no EARS keyword`, item.n);
    }
  }

  const mustNever = found.get('Must never');
  if (mustNever !== undefined) {
    const table = rows(mustNever);
    for (const row of table) {
      const named = (row.cells.at(-1) ?? '').match(/\bA\d+\b/g) ?? [];
      if (!named.some((id) => ids.has(id))) {
        error(`${row.cells[0] || 'row'}: names no acceptance item`, row.n);
      }
    }
    if (table.length === 0 && !/^None\s+-\s+user:\s*["“][^"”]{3,}["”]/m.test(bodyText(mustNever))) {
      error('## Must never: no rows and no None - user: "…"', mustNever.line);
    }
  }

  const openLine = lines.find((line) => OPEN_QUESTIONS.test(line.text));
  const open = openLine === undefined ? undefined : OPEN_QUESTIONS.exec(openLine.text)![1]!;

  const external = found.get('External behavior');
  if (external !== undefined) {
    const table = rows(external);
    for (const row of table) {
      const by = (row.cells[1] ?? '').toLowerCase();
      if (!(VERIFIED_BY as readonly string[]).includes(by)) {
        error(`external behavior: unknown verified by "${row.cells[1] ?? ''}"`, row.n);
      } else if (by === 'assumed' && !/\bblocks\b/.test(open ?? '')) {
        error('external behavior: assumed with no blocks question', row.n);
      }
      const evidence = row.cells[2] ?? '';
      if (evidence === '') {
        error('external behavior: no evidence', row.n);
      } else if ((SOURCED_BY as readonly string[]).includes(by)) {
        for (const message of sourceProblems(row.cells[0] ?? '', by, evidence, source)) {
          error(message, row.n);
        }
      }
    }
    if (table.length === 0 && !/^None\s+-\s+\S/m.test(bodyText(external))) {
      error('## External behavior: no rows and no None - <why>', external.line);
    }
  }

  const answers = found.get('Answers');
  const quoted = QUOTE.test(bodyText(answers));

  const assumptions = found.get('Assumptions');
  if (assumptions !== undefined) {
    for (const row of rows(assumptions)) {
      const [what = '', chosen = '', rationale = '', confirmed = ''] = row.cells;
      if (chosen === '') {
        error(`assumption "${what}": empty default`, row.n);
      }
      if (rationale === '') {
        error(`assumption "${what}": empty rationale`, row.n);
      }
      if (/^n\b/i.test(confirmed) && /^none\b/i.test(open ?? '')) {
        error('assumption not confirmed but open questions reads none', row.n);
      }
      if (/^y\b/i.test(confirmed) && !quoted) {
        error(`assumption "${what}": confirmed with no quoted reply under ## Answers`, row.n);
      }
    }
    if (open === undefined) {
      warn('no **Open questions:** line', assumptions.line);
    }
  }

  if (answers !== undefined) {
    const lines = answers.body.filter((line) => /^[-*]\s/.test(line.text));
    for (const line of lines) {
      if (!QUOTE.test(line.text)) {
        error('answer has no quoted reply', line.n);
      } else if (!/\b(A\d+|N\d+)\b|\bAssumptions\b|\bOut of scope\b/i.test(line.text.replace(QUOTES, ''))) {
        error('answer names nothing that carries it', line.n);
      }
    }
    if (lines.length === 0 && !/^none\s+-/im.test(bodyText(answers))) {
      error('## Answers: no lines and no none - no question was asked', answers.line);
    }
  }

  return problems.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
}
