// `fsd check prep` (docs/spec/check-prep/flavor.md): the structure a Prep needs before it is presented, against its
// Flavor. Pure: both texts come in, the problems go out as values.

import { approvalMessage, approvalState } from './approval.js';
import { APPROVED, sections, unfenced, type FlavorProblem } from './flavorCheck.js';
import { parseItems, parseProofs } from './proofs.js';

/** The sections every Prep has, after the `# <title>` and the frontmatter that `fsd donut new` wrote. */
export const PREP_SECTIONS = ['Delivery order', 'Proofs', 'Files touched', 'Out of scope'] as const;

/** Why the Prep is not checked at all: its Flavor has no approval in the user's words. */
export const FLAVOR_NOT_APPROVED =
  'the Flavor is not approved (run: present the Flavor, then fsd approve flavor <donut> --user "<their words>")';

const DELIVERY_ITEM = /^###\s+(\d+)\b/;
const CLOSES = /^Closes\s*:\s*(.*)$/i;
const RUN_PROOF = /^run\s+([\w.-]+)\s*\|/i;

/**
 * Why the Flavor a later stage rests on does not count as approved, or null when it does: no approval, or an approval
 * whose sha differs from the Flavor now. An approval with no sha still counts (Flavors approved before the sha).
 *
 * @param flavor The Flavor's text.
 * @param donut The donut slug, for the command to run.
 * @returns The problem, or null.
 */
export function flavorApproval(flavor: string, donut: string): FlavorProblem | null {
  const state = approvalState(flavor, APPROVED);
  if (state.state === 'missing') {
    return { file: 'flavor.md', message: FLAVOR_NOT_APPROVED.replace('<donut>', donut), warning: false };
  }
  const message = approvalMessage('flavor', donut, state, false);
  return message === null ? null : { file: 'flavor.md', message, warning: false };
}

/**
 * Everything `fsd check prep` refuses in a Prep, in the order the file shows it. An empty list means it passes. With an
 * unapproved Flavor, that is the only problem.
 *
 * @param plan The Prep's text (`prep.md`).
 * @param flavor The Flavor's text.
 * @param donut The donut slug, for the command a problem names.
 * @returns The problems; none of them is a warning.
 */
export function prepProblems(plan: string, flavor: string, donut = '<donut>'): FlavorProblem[] {
  const unapproved = flavorApproval(flavor, donut);
  if (unapproved !== null) {
    return [unapproved];
  }
  const problems: FlavorProblem[] = [];
  const error = (message: string, line?: number): void => {
    problems.push({ ...(line !== undefined ? { line } : {}), message, warning: false });
  };

  const lines = unfenced(plan);
  const found = sections(lines);
  for (const name of PREP_SECTIONS) {
    if (!found.has(name)) {
      error(`missing section: ## ${name}`);
    }
  }
  for (const line of lines) {
    if (line.text.startsWith('**Approved**') && !APPROVED.test(line.text)) {
      error('malformed **Approved** line', line.n);
    }
  }

  const items = parseItems(flavor);
  const order = found.get('Delivery order');
  if (order !== undefined) {
    const closed = new Set<string>();
    const numbers = new Set<string>();
    const body = order.body;
    let count = 0;
    for (let i = 0; i < body.length; i++) {
      const number = DELIVERY_ITEM.exec(body[i]!.text)?.[1];
      if (number === undefined) {
        continue;
      }
      count++;
      if (numbers.has(number)) {
        error(`${number}: duplicate number`, body[i]!.n);
      }
      numbers.add(number);
      const next = body.slice(i + 1).find((line) => line.text !== '');
      const closes = next === undefined || next.text.startsWith('#') ? undefined : CLOSES.exec(next.text);
      const ids = closes?.[1]?.match(/\bA\d+\b/g) ?? [];
      if (ids.length === 0) {
        error(`${number}: no Closes line`, body[i]!.n);
      }
      for (const id of ids) {
        if (items.includes(id)) {
          closed.add(id);
        } else {
          error(`${number}: closes ${id}, not in the Flavor`, next!.n);
        }
      }
    }
    if (count === 0) {
      error('no delivery items', order.line);
    }
    for (const item of items) {
      if (!closed.has(item)) {
        error(`${item}: closed by no delivery item`);
      }
    }
  }

  if (found.has('Proofs')) {
    const proofs = parseProofs(plan);
    if (proofs.runs.size === 0) {
      error('no Run line in ## Proofs');
    }
    if (proofs.build === undefined) {
      error('no Build line in ## Proofs');
    }
    for (const item of items) {
      if (!proofs.proofs.some((proof) => proof.item === item)) {
        error(`${item}: no proof in ## Proofs`);
      }
    }
    for (const { item, proof } of proofs.proofs) {
      if (!items.includes(item)) {
        error(`${item}: proof of an item the Flavor lacks`);
        continue;
      }
      const run = RUN_PROOF.exec(proof)?.[1];
      if (run !== undefined && !proofs.runs.has(run)) {
        error(`${item}: no such run ${run}`);
      }
    }
  }

  return problems.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
}
