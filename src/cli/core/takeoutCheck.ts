// `fsd check takeout` (docs/spec/check-takeout/flavor.md): the closing gate of a delivery. Pure: the files and what git
// answered come in, the problems go out as values.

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

/** What git answered for the gate. */
export interface TakeoutGit {
  /** The full sha of the last commit that changed a file outside `bakery/`, or null with no such commit. */
  lastCode: string | null;
  /** The changed or new files outside `bakery/` now. */
  dirty: string[];
  /** The full sha of a commit git knows by this name (the `**HEAD**` of `proofs.md`, a `Closed` cell), or null. */
  resolve: (ref: string) => string | null;
}

const HEAD_LINE = /^\*\*HEAD\*\*:\s*(\S+)/;
const TREE_LINE = /^\*\*Tree\*\*:\s*(.+)$/;
const USER_WORDS = /^user:\s*["“][^"”]{3,}["”]/;
const SHA = /^[0-9a-f]{7,40}$/i;
const RUN_TASTE = (donut: string): string => `(run: fsd check taste ${donut})`;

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

const short = (sha: string): string => sha.slice(0, 7);

/**
 * Everything that keeps a delivery from being done, in the order of the files: approvals, `proofs.md`, the tree, the
 * Taste's findings. An empty list means it is done.
 *
 * @param donut The donut slug, for the messages.
 * @param files The Flavor, the Prep (`prep.md`), `proofs.md` and `taste.md`.
 * @param git What git answered.
 * @returns The problems.
 */
export function takeoutProblems(donut: string, files: TakeoutFiles, git: TakeoutGit): TakeoutProblem[] {
  const problems: TakeoutProblem[] = [];
  const add = (file: string | undefined, message: string, line?: number): void => {
    problems.push({ ...(file !== undefined ? { file } : {}), ...(line !== undefined ? { line } : {}), message });
  };

  // The Flavor and the Prep count only when approved with a sha equal to the file now.
  const approvals = [
    [
      'flavor',
      'flavor.md',
      files.flavor,
      "the Flavor is not approved (run: present the Flavor and write **Approved** with the user's words)",
    ],
    [
      'prep',
      'prep.md',
      files.plan,
      "the Prep is not approved (run: present the Prep and write **Approved** with the user's words)",
    ],
  ] as const;
  for (const [stage, file, text, missing] of approvals) {
    const state = approvalState(text, APPROVED);
    const message = state.state === 'missing' ? missing : approvalMessage(stage, donut, state);
    if (message !== null) {
      add(file, message);
    }
  }

  const proofLines = unfenced(files.proofs);
  const head = proofLines.map((line) => HEAD_LINE.exec(line.text)?.[1]).find((value) => value !== undefined);
  const proofsCommit = head === undefined || head === 'none' ? null : git.resolve(head);
  if (proofsCommit === null) {
    add('proofs.md', `no HEAD (run: commit, then fsd check taste ${donut})`);
  } else if (git.lastCode !== null && proofsCommit !== git.lastCode) {
    add(
      'proofs.md',
      `written at ${short(proofsCommit)}, code changed since at ${short(git.lastCode)} ${RUN_TASTE(donut)}`,
    );
  }
  const tree = proofLines.map((line) => TREE_LINE.exec(line.text)?.[1]).find((value) => value !== undefined);
  if (tree !== undefined && tree.trim() !== 'clean') {
    add('proofs.md', 'the tree was dirty');
  }
  const table = proofRows(files.proofs);
  for (const row of table) {
    if (row.result !== 'pass') {
      add('proofs.md', `${row.item}: ${row.result}`);
    }
  }
  for (const item of parseItems(files.flavor)) {
    if (!table.some((row) => row.item === item)) {
      add('proofs.md', `${item}: no row ${RUN_TASTE(donut)}`);
    }
  }

  if (git.dirty.length > 0) {
    add(undefined, `tree dirty: ${git.dirty.slice(0, 5).join(', ')} (run: commit, then fsd check taste ${donut})`);
  }

  const findings = sections(unfenced(files.taste)).get('Findings');
  if (findings === undefined) {
    add('taste.md', 'missing section: ## Findings');
  } else {
    const found = rows(findings);
    for (const row of found) {
      const closed = (row.cells[3] ?? '').replace(/`/g, '').trim();
      if (closed === '') {
        add('taste.md', `finding not closed: ${row.cells[0] ?? ''}`, row.n);
      } else if (!USER_WORDS.test(closed) && !(SHA.test(closed) && git.resolve(closed) !== null)) {
        add('taste.md', "closed by neither a commit nor the user's words", row.n);
      }
    }
    const none = findings.body.some((line) => /^None\s+-\s+\S/.test(line.text));
    if (found.length === 0 && !none) {
      add('taste.md', '## Findings: no rows and no None - <the probes run>', findings.line);
    }
  }
  return problems;
}
