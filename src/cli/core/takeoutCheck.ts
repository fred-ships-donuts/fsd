// `fsd check takeout` (docs/spec/check-takeout/flavor.md): the closing gate of a delivery. Pure: the documents and
// what the code is now come in, the problems go out as values.

import { rows, sections, unfenced } from './flavorCheck.js';
import { parseItems } from './proofs.js';
import { approvalMessage, approvalState } from './approval.js';
import { APPROVED } from './flavorCheck.js';

/** One thing that keeps a delivery from being done: the file it is in, the 1-based line when there is one, the text. */
export interface TakeoutProblem {
  file?: string;
  line?: number;
  message: string;
}

/** The four documents the gate reads, as text. */
export interface TakeoutFiles {
  flavor: string;
  plan: string;
  proofs: string;
  taste: string;
}

/** What the code of the project is now. */
export interface TakeoutCode {
  /** The code id, as `fsd check taste` writes it. */
  id: string;
  /** True when a test file of the code has this text. */
  hasTest: (name: string) => boolean;
}

const CODE_LINE = /^\*\*Code\*\*:\s*(\S+)/;
// The test that proves a fix is named after its item, as every test of a delivery.
const FIXED = /^fixed\s+-\s+(A\d+[\s_].*\S)$/;
// A finding the user takes as it is; `user: "<their words>"` is the form of before.
const ACCEPTED = /^(?:accepted\s+-\s+\S|user:\s*["“][^"”]{3,}["”])/;
const RUN_TASTE = (donut: string): string => `(call the skill fsd-taste, then fsd check taste ${donut})`;

/**
 * The rows of the `| Item | Proof | Result |` table of `proofs.md`, the command outputs below it left out.
 *
 * @param proofs The text of `proofs.md`.
 * @returns Each row's item and its result, bold marks removed.
 */
function proofRows(proofs: string): { item: string; result: string }[] {
  const out: { item: string; result: string }[] = [];
  for (const { text } of unfenced(proofs)) {
    const cells = text.startsWith('|') ? text.replace(/^\||\|$/g, '').split('|') : [];
    if (cells.length !== 3 || /^\s*-+\s*$/.test(cells[0] ?? '') || cells[0]?.trim() === 'Item') {
      continue;
    }
    out.push({ item: (cells[0] ?? '').trim(), result: (cells[2] ?? '').replace(/\*\*/g, '').trim() });
  }
  return out;
}

/**
 * Everything that keeps a delivery from being done, in the order of the files: approvals, `proofs.md`, the
 * Code the Taste cites, its findings. An empty list means it is done.
 *
 * @param donut The donut slug, for the messages.
 * @param files The Flavor, the Prep (`prep.md`), `proofs.md` and `taste.md`.
 * @param code What the code is now.
 * @returns The problems.
 */
export function takeoutProblems(donut: string, files: TakeoutFiles, code: TakeoutCode): TakeoutProblem[] {
  const problems: TakeoutProblem[] = [];
  const add = (file: string | undefined, message: string, line?: number): void => {
    problems.push({ ...(file !== undefined ? { file } : {}), ...(line !== undefined ? { line } : {}), message });
  };

  // The Flavor and the Prep count only when approved with a sha equal to the file now.
  for (const [stage, file, text] of [
    ['flavor', 'flavor.md', files.flavor],
    ['prep', 'prep.md', files.plan],
  ] as const) {
    const message = approvalMessage(stage, donut, approvalState(text, APPROVED));
    if (message !== null) {
      add(file, message);
    }
  }

  const written = unfenced(files.proofs)
    .map((line) => CODE_LINE.exec(line.text)?.[1])
    .find((value) => value !== undefined);
  if (written !== code.id) {
    add('proofs.md', `the code changed after the proofs ${RUN_TASTE(donut)}`);
  }
  const table = proofRows(files.proofs);
  for (const row of table) {
    if (row.result !== 'pass') {
      add('proofs.md', `${row.item}: ${row.result} (call the skill fsd-fry)`);
    }
  }
  for (const item of parseItems(files.flavor)) {
    if (!table.some((row) => row.item === item)) {
      add('proofs.md', `${item}: no row ${RUN_TASTE(donut)}`);
    }
  }

  const taste = sections(unfenced(files.taste));
  // Proofs with no code id are already refused above.
  if (written !== undefined && !taste.get('Checked')?.body.some((line) => line.text.includes(written))) {
    add('taste.md', 'it does not cite the Code of proofs.md (call the skill fsd-taste)');
  }
  const findings = taste.get('Findings');
  if (findings === undefined) {
    add('taste.md', 'missing section: ## Findings');
  } else {
    const found = rows(findings);
    for (const row of found) {
      const closed = (row.cells[3] ?? '').replace(/`/g, '').trim();
      if (closed === '') {
        add('taste.md', `finding not closed: ${row.cells[0] ?? ''}`, row.n);
      } else if (!ACCEPTED.test(closed) && !code.hasTest(FIXED.exec(closed)?.[1] ?? '')) {
        add('taste.md', 'closed by neither a fix with its test nor `accepted - <why>`', row.n);
      }
    }
    const none = findings.body.some((line) => /^None\s+-\s+\S/.test(line.text));
    if (found.length === 0 && !none) {
      add('taste.md', '## Findings: no rows and no None - <the probes run>', findings.line);
    }
  }
  return problems;
}
