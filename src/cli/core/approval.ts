import { createHash } from 'node:crypto';
import { unfenced } from './flavorCheck.js';

// The user's approval of a document of the chain (bakery/kitchen/expediter/flavor.md): the `**Approved**` or
// `**Verdict**` line, the sha it carries and whether it still matches the file. Pure: text in, values out.

/** The stages a user approves, and the file each one lives in. */
export const APPROVAL_FILES = { craving: 'craving.md', flavor: 'flavor.md', prep: 'prep.md' } as const;
export type ApprovalStage = keyof typeof APPROVAL_FILES;

/** The verdicts `fsd approve craving` writes (bakery/kitchen/donut-folder/flavor.md A11); `build`, written before, reads as `bake`. */
export const VERDICTS = ['bake', 'smaller', 'not now', 'do not build'] as const;
export type Verdict = (typeof VERDICTS)[number];

const SHA_AT_END = /\s+-\s+sha:\s*([0-9a-f]{12})\s*$/;
const APPROVAL_LINE = /^\*\*(Approved|Verdict)\*\*/;
const FRONTMATTER = /^---\n[\s\S]*?\n---(?:\n|$)/;

/** The user's words as a line can carry them: one line, 3 characters or more, no quote of any kind. */
export const isUserWords = (words: string | undefined): words is string =>
  words !== undefined && /^[^"“”\r\n]+$/.test(words) && words.trim().length >= 3;

/**
 * The sha an approval line carries for `text`: the first 12 hex characters of the sha256 of the text with LF endings,
 * without its leading YAML frontmatter and without its `**Approved**` and `**Verdict**` lines outside fenced blocks.
 *
 * @param text The document as it is on disk.
 * @returns 12 lowercase hex characters.
 */
export function approvalSha(text: string): string {
  const body = text.replace(/\r\n/g, '\n').replace(FRONTMATTER, '');
  const drop = new Set(
    unfenced(body)
      .filter((line) => APPROVAL_LINE.test(line.text))
      .map((line) => line.n),
  );
  const kept = body.split('\n').filter((_, index) => !drop.has(index + 1));
  return createHash('sha256').update(kept.join('\n')).digest('hex').slice(0, 12);
}

/** Whether an approval holds for the text now. */
export type ApprovalState =
  | { state: 'missing' }
  | { state: 'unhashed' }
  | { state: 'changed'; old: string; now: string }
  | { state: 'approved'; sha: string };

/**
 * Whether `text` carries a well-formed approval line and whether its sha matches the text now.
 *
 * @param text The document.
 * @param pattern The pattern of a well-formed line (`APPROVED` or the Verdict pattern).
 * @returns `missing` with no well-formed line, `unhashed` when it has no sha, `changed` when the sha differs.
 */
export function approvalState(text: string, pattern: RegExp): ApprovalState {
  const line = unfenced(text).find((candidate) => pattern.test(candidate.text));
  if (line === undefined) {
    return { state: 'missing' };
  }
  const old = SHA_AT_END.exec(line.text)?.[1];
  if (old === undefined) {
    return { state: 'unhashed' };
  }
  const now = approvalSha(text);
  return old === now ? { state: 'approved', sha: now } : { state: 'changed', old, now };
}

/**
 * The text with its approval lines outside fences blanked, line numbers kept: what the structure check of `fsd approve`
 * reads, so a stale or malformed approval never stops its own replacement.
 *
 * @param text The document.
 * @returns The same lines, the approval ones empty.
 */
export function withoutApproval(text: string): string {
  const drop = new Set(
    unfenced(text)
      .filter((line) => APPROVAL_LINE.test(line.text))
      .map((line) => line.n),
  );
  return text
    .split('\n')
    .map((line, index) => (drop.has(index + 1) ? '' : line))
    .join('\n');
}

/**
 * Writes `line` (with no sha yet) into `text` under its header block, replacing every approval line outside fences, and
 * appends the sha of the result. The header block is the `- ` lines right after the first `# ` title; with none, the
 * line goes right under the title; with no title, right after the frontmatter.
 *
 * @param text The document.
 * @param line The approval line without its sha suffix.
 * @returns The new text and the sha it carries.
 */
export function placeApproval(text: string, line: string): { text: string; sha: string } {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const frontmatter = FRONTMATTER.exec(text.replace(/\r\n/g, '\n'))?.[0] ?? '';
  const head = frontmatter.split('\n').length - 1;
  const drop = new Set(
    unfenced(text)
      .filter((candidate) => APPROVAL_LINE.test(candidate.text))
      .map((candidate) => candidate.n - 1),
  );
  const lines: string[] = [];
  text.split(/\r?\n/).forEach((raw, index) => {
    if (!drop.has(index)) {
      lines.push(raw);
    } else if (lines.at(-1)?.trim() === '' && (text.split(/\r?\n/)[index + 1] ?? '').trim() === '') {
      lines.pop();
    }
  });

  const title = lines.findIndex((raw, index) => index >= head && /^#\s/.test(raw));
  let at = title === -1 ? head : title + 1;
  if (title !== -1) {
    let next = at;
    while (lines[next]?.trim() === '') {
      next++;
    }
    if (lines[next]?.startsWith('- ')) {
      while (lines[next]?.startsWith('- ')) {
        next++;
      }
      at = next;
    }
  }
  const marker = '\u0000approval\u0000';
  const insert = ['', marker];
  if ((lines[at] ?? '').trim() !== '') {
    insert.push('');
  }
  lines.splice(at, 0, ...insert);
  const placed = lines.join(eol);
  const sha = approvalSha(placed.replace(marker, line));
  return { text: placed.replace(marker, `${line} - sha: ${sha}`), sha };
}

/** The approval line of a Flavor or a Prep, without its sha. */
export const approvedLine = (date: string, words: string): string => `**Approved**: ${date} - user: "${words}"`;

/** The verdict line of a Craving, without its sha. */
export const verdictLine = (verdict: Verdict, why: string, words: string): string =>
  `**Verdict**: ${verdict} - ${why} - user: "${words}"`;

/**
 * Why an approval does not hold, as the gate prints it after the file's name, or null when it holds.
 *
 * @param stage The stage of the document.
 * @param donut The donut slug, for the command to run.
 * @param state The approval's state.
 * @param requireSha Whether an approval with no sha fails.
 * @returns The message, or null.
 */
export function approvalMessage(
  stage: ApprovalStage,
  donut: string,
  state: ApprovalState,
  requireSha = true,
): string | null {
  switch (state.state) {
    case 'missing':
      return `not approved (run: present it, then fsd approve ${stage} ${donut} --user "<their words>")`;
    case 'unhashed':
      return requireSha ? `the approval has no sha (run: fsd approve ${stage} ${donut} --user "<their words>")` : null;
    case 'changed':
      return `changed after approval, sha ${state.old} now ${state.now} (run: present it again, then fsd approve ${stage} ${donut})`;
    case 'approved':
      return null;
  }
}
