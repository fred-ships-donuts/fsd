// `fsd check done` (docs/spec/check-done/flavor.md): the closing gate of a delivery. Pure: the files and what git
// answered come in, the problems go out as values.

import { rows, sections, unfenced } from './flavorCheck.js';
import { parseItems } from './proofs.js';
import { isApproved } from './trayCheck.js';

/** One thing that keeps a delivery from being done: the file it is in, the 1-based line when there is one, the text. */
export interface DoneProblem {
  file?: string;
  line?: number;
  message: string;
}

/** The four documents the gate reads, as text. */
export interface DoneFiles {
  flavor: string;
  plan: string;
  proofs: string;
  taste: string;
}

/** What git answered for the gate. */
export interface DoneGit {
  /** The full sha of the last commit that changed a file outside `nook/`, or null with no such commit. */
  lastCode: string | null;
  /** The changed or new files outside `nook/` now. */
  dirty: string[];
  /** The full sha of a commit git knows by this name (the `**HEAD**` of `proofs.md`, a `Closed` cell), or null. */
  resolve: (ref: string) => string | null;
}

const HEAD_LINE = /^\*\*HEAD\*\*:\s*(\S+)/;
const TREE_LINE = /^\*\*Tree\*\*:\s*(.+)$/;
const USER_WORDS = /^user:\s*["“][^"”]{3,}["”]/;
const SHA = /^[0-9a-f]{7,40}$/i;
const RUN_TASTE = (task: string): string => `(run: fsd check taste ${task})`;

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
 * @param task The task slug, for the messages.
 * @param files The Flavor, the Tray (`plan.md`), `proofs.md` and `taste.md`.
 * @param git What git answered.
 * @returns The problems.
 */
export function doneProblems(task: string, files: DoneFiles, git: DoneGit): DoneProblem[] {
  const problems: DoneProblem[] = [];
  const add = (file: string | undefined, message: string, line?: number): void => {
    problems.push({ ...(file !== undefined ? { file } : {}), ...(line !== undefined ? { line } : {}), message });
  };

  if (!isApproved(files.flavor)) {
    add(
      'flavor.md',
      "the Flavor is not approved (run: present the Flavor and write **Approved** with the user's words)",
    );
  }
  if (!isApproved(files.plan)) {
    add('plan.md', "the Tray is not approved (run: present the Tray and write **Approved** with the user's words)");
  }

  const proofLines = unfenced(files.proofs);
  const head = proofLines.map((line) => HEAD_LINE.exec(line.text)?.[1]).find((value) => value !== undefined);
  const proofsCommit = head === undefined || head === 'none' ? null : git.resolve(head);
  if (proofsCommit === null) {
    add('proofs.md', `no HEAD (run: commit, then fsd check taste ${task})`);
  } else if (git.lastCode !== null && proofsCommit !== git.lastCode) {
    add(
      'proofs.md',
      `written at ${short(proofsCommit)}, code changed since at ${short(git.lastCode)} ${RUN_TASTE(task)}`,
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
      add('proofs.md', `${item}: no row ${RUN_TASTE(task)}`);
    }
  }

  if (git.dirty.length > 0) {
    add(undefined, `tree dirty: ${git.dirty.slice(0, 5).join(', ')} (run: commit, then fsd check taste ${task})`);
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
