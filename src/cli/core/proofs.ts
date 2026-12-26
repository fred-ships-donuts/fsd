// `fsd check taste` (docs/spec/check/flavor.md): reads the Flavor's acceptance items and the Prep's `## Proofs`, judges
// each proof against the output of the commands, and writes `proofs.md`. Pure: running the commands is the caller's.

/**
 * The `Run <name>:` commands, the `A<n>:` proofs and the `Build:` commands of a Prep's `## Proofs` section. `build` is
 * undefined with no `Build:` line and empty for `Build: none - <why>`.
 */
export interface ProofsSection {
  runs: Map<string, string>;
  proofs: { item: string; proof: string }[];
  build?: string[];
}

/** What one command printed (stdout and stderr, ANSI codes removed) and its exit code. */
export interface CommandResult {
  code: number;
  output: string;
}

/** One row of `proofs.md`: the item (or `Run <name>`), the proof as written, and the result (`pass` or why not). */
export interface ProofRow {
  item: string;
  proof: string;
  result: string;
}

const ITEM_HEADING = /^###\s+(A\d+)\b/;
const RUN_LINE = /^Run\s+([\w.-]+)\s*:\s*(.+)$/;
const PROOF_LINE = /^(A\d+)\s*:\s*(.+)$/;
const RUN_PROOF = /^run\s+([\w.-]+)\s*\|\s*(.+)$/i;
const BUILD_LINE = /^Build\s*:\s*(.+)$/i;
const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]/g;
const TAIL = 15;

const unquote = (text: string): string =>
  text
    .trim()
    .replace(/^`+|`+$/g, '')
    .trim();

// The lines of a Markdown text outside fenced blocks: a fence holds an example, never an item or a proof.
function* unfenced(text: string): Generator<string> {
  let fenced = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('```')) {
      fenced = !fenced;
      continue;
    }
    if (!fenced) {
      yield line;
    }
  }
}

/**
 * The acceptance items of a Flavor, from its `### A<n> …` headings.
 *
 * @param flavor The Flavor's text.
 * @returns The ids (`A1`, `A2`, …) in the order they appear, each once.
 */
export function parseItems(flavor: string): string[] {
  const items: string[] = [];
  for (const line of unfenced(flavor)) {
    const id = ITEM_HEADING.exec(line)?.[1];
    if (id !== undefined && !items.includes(id)) {
      items.push(id);
    }
  }
  return items;
}

/**
 * The commands of a `Build:` line: each one between backticks, or the text split on `;` when there are none.
 *
 * @param value What follows `Build:`.
 * @returns The commands in order; empty for `none - <why>`.
 */
export function buildCommands(value: string): string[] {
  if (/^none\b/i.test(value.trim())) {
    return [];
  }
  const quoted = [...value.matchAll(/`([^`]+)`/g)].map((match) => (match[1] ?? '').trim());
  return (quoted.length > 0 ? quoted : value.split(';').map((part) => part.trim())).filter(Boolean);
}

/**
 * The `## Proofs` section of a Prep: `Run <name>: \`<command>\`` lines, `A<n>: <proof>` lines and a `Build:` line (a
 * leading `- ` or `* ` is allowed), up to the next `#` or `##` heading.
 *
 * @param plan The Prep's text (`prep.md`).
 * @returns The runs by name and the proofs in order; both empty when there is no such section.
 */
export function parseProofs(plan: string): ProofsSection {
  const section: ProofsSection = { runs: new Map(), proofs: [] };
  let inside = false;
  for (const raw of unfenced(plan)) {
    if (/^#{1,2}\s/.test(raw)) {
      inside = /^##\s+Proofs\s*$/i.test(raw);
      continue;
    }
    if (!inside) {
      continue;
    }
    const line = raw.replace(/^[-*]\s+/, '');
    const run = RUN_LINE.exec(line);
    if (run) {
      section.runs.set(run[1] ?? '', unquote(run[2] ?? ''));
      continue;
    }
    const proof = PROOF_LINE.exec(line);
    if (proof) {
      section.proofs.push({ item: proof[1] ?? '', proof: (proof[2] ?? '').trim() });
      continue;
    }
    const build = BUILD_LINE.exec(line);
    if (build) {
      section.build = buildCommands(build[1] ?? '');
    }
  }
  return section;
}

/**
 * The commands to run, each once, in the order the proofs first need them: the `Run` lines that a proof of a Flavor
 * item names and the lone commands, then the `Build:` commands.
 *
 * @param section The Prep's proofs.
 * @param items The Flavor's items; a proof of another item is not run.
 * @returns The distinct commands.
 */
export function commandsToRun(section: ProofsSection, items: readonly string[]): string[] {
  const commands: string[] = [];
  for (const { item, proof } of section.proofs) {
    if (!items.includes(item)) {
      continue;
    }
    const run = RUN_PROOF.exec(proof);
    const command = run ? section.runs.get(run[1] ?? '') : unquote(proof);
    if (command !== undefined && command !== '' && !commands.includes(command)) {
      commands.push(command);
    }
  }
  for (const command of section.build ?? []) {
    if (!commands.includes(command)) {
      commands.push(command);
    }
  }
  return commands;
}

/**
 * Removes the terminal color codes from a command's output.
 *
 * @param text The raw output.
 * @returns The same text without ANSI escape sequences.
 */
export const stripAnsi = (text: string): string => text.replace(ANSI, '');

/**
 * Whether every word of `expected` appears on one line of `output`, in that order, with anything between them.
 *
 * @param output What a command printed.
 * @param expected The words after the `|` of a proof.
 * @returns false for an empty `expected`.
 * @example
 * sees('✔ A1 rejects an empty title (2ms)', '✔ A1 rejects'); // true
 */
export function sees(output: string, expected: string): boolean {
  const words = expected.split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return false;
  }
  const pattern = new RegExp(words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*?'));
  return output.split(/\r?\n/).some((line) => pattern.test(line));
}

/**
 * Judges every proof. A `run` proof passes when its words appear in the run's output; when they do not, it is `fail`
 * after a non-zero exit and `no test ran` after a zero one. A lone command passes with exit 0. An item with no proof is
 * `no proof`, a proof of an item the Flavor does not have is `unknown item`, and a `run` with no `Run` line is
 * `no such run`. A run that exits non-zero adds its own failing row, and each `Build:` command adds a `Build` row.
 *
 * @param items The Flavor's items.
 * @param section The Prep's proofs.
 * @param results The result of each command of {@link commandsToRun}.
 * @returns The rows: per item in Flavor order, then the unknown items, the failed runs and the build.
 */
export function judgeProofs(
  items: readonly string[],
  section: ProofsSection,
  results: ReadonlyMap<string, CommandResult>,
): ProofRow[] {
  const rows: ProofRow[] = [];
  const failedRuns: string[] = [];
  for (const item of items) {
    const proofs = section.proofs.filter((proof) => proof.item === item);
    if (proofs.length === 0) {
      rows.push({ item, proof: '(none)', result: 'no proof' });
    }
    for (const { proof } of proofs) {
      const run = RUN_PROOF.exec(proof);
      if (run) {
        const name = run[1] ?? '';
        const command = section.runs.get(name);
        const result = command === undefined ? undefined : results.get(command);
        if (result === undefined) {
          rows.push({ item, proof, result: 'no such run' });
          continue;
        }
        if (result.code !== 0 && !failedRuns.includes(name)) {
          failedRuns.push(name);
        }
        const seen = sees(result.output, run[2] ?? '');
        rows.push({ item, proof, result: seen ? 'pass' : result.code !== 0 ? 'fail' : 'no test ran' });
        continue;
      }
      const result = results.get(unquote(proof));
      rows.push({ item, proof, result: result?.code === 0 ? 'pass' : 'fail' });
    }
  }
  for (const { item, proof } of section.proofs) {
    if (!items.includes(item)) {
      rows.push({ item, proof, result: 'unknown item' });
    }
  }
  for (const name of failedRuns) {
    const code = results.get(section.runs.get(name) ?? '')?.code;
    rows.push({ item: `Run ${name}`, proof: section.runs.get(name) ?? '', result: `fail - exit ${code}` });
  }
  for (const command of section.build ?? []) {
    const code = results.get(command)?.code;
    rows.push({ item: 'Build', proof: command, result: code === 0 ? 'pass' : `fail - exit ${code ?? 'none'}` });
  }
  return rows;
}

/** What `proofs.md` records besides the rows. */
export interface ProofsReport {
  donut: string;
  /** The code id after the proofs, or `none` when a file changed while they ran: no proof saw that code. */
  code: string;
  /** The files that changed while the proofs ran. */
  changed: string[];
  rows: ProofRow[];
  outputs: { command: string; result: CommandResult }[];
}

const cell = (text: string): string => text.replace(/\|/g, '/').replace(/`/g, '').slice(0, 110);

/**
 * Counts the rows that did not pass.
 *
 * @param rows The judged proofs.
 * @returns How many have a result other than `pass`.
 */
export const failedRows = (rows: readonly ProofRow[]): number => rows.filter((row) => row.result !== 'pass').length;

/**
 * The summary lines of a check: the code id and the counts, as printed and as written at the top of `proofs.md`.
 *
 * @param report The check's result.
 * @returns Two lines.
 */
export function proofsSummary(report: ProofsReport): string[] {
  const failed = failedRows(report.rows) + (report.changed.length > 0 ? 1 : 0);
  return [`Code: ${report.code}`, `Result: ${report.rows.length - failedRows(report.rows)} pass, ${failed} fail`];
}

/**
 * The text of `bakery/bench/<donut>/proofs.md`: the summary, one table row per proof, and the last 15 lines of each
 * command's output (a run of three backticks inside it becomes three quotes, so it cannot close the block).
 *
 * @param report The check's result.
 * @returns The Markdown, ending in a line break.
 */
export function renderProofs(report: ProofsReport): string {
  const out = [
    `# ${report.donut} proofs`,
    '',
    ...proofsSummary(report).map((line) => `**${line.replace(': ', '**: ')}`),
  ];
  out.push('**Shell**: /bin/sh', '', '| Item | Proof | Result |', '| --- | --- | --- |');
  for (const row of report.rows) {
    out.push(`| ${row.item} | \`${cell(row.proof)}\` | ${row.result === 'pass' ? 'pass' : `**${row.result}**`} |`);
  }
  if (report.outputs.length > 0) {
    out.push('', '## Output', '');
    for (const { command, result } of report.outputs) {
      const lines = result.output
        .trim()
        .split(/\r?\n/)
        .slice(-TAIL)
        .map((line) => line.replace(/```/g, "'''"));
      out.push(
        `\`${cell(command)}\` - exit ${result.code}`,
        '',
        '```',
        ...(lines[0] ? lines : ['(no output)']),
        '```',
        '',
      );
    }
  }
  return out.join('\n').trimEnd() + '\n';
}
