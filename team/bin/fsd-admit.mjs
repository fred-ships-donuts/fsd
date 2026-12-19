// fsd-admit.mjs — admission of team issues (F3.5, T3.5.2; D8). An issue created by an agent gets the awaiting-author label and stays
// off the board. Only the author's decision releases it: an author comment that starts with "Decision (author, …)".
//   decision(text)               'accept' | 'reject' | null (the decision does not say)
//   admission(issues, { author }) → actions: { type: 'admit', n } (removes the label and puts it in Backlog) · { type: 'close', n, reason }
// issues: [{ number, labels: [{ name }], comments: [{ author: { login }, body }] }]. The last author decision wins.
// The keyword regexes keep the Portuguese words on purpose: they read what the author writes.
/**
 * Label that holds an agent-created issue off the board until the author decides on it.
 */
export const HELD = 'awaiting-author';
const norm = (l) =>
  String(l || '')
    .replace(/^app\//, '')
    .replace(/\[bot\]$/, '')
    .toLowerCase();
/**
 * Reads the author's decision from a comment. Only a comment that starts with "Decision (author, …)" counts; the rest of the
 * text must say accept or reject (English or Portuguese keywords), not both.
 * @param {string | null | undefined} text Body of the comment.
 * @returns {'accept' | 'reject' | null} The decision, or `null` when the text is not a decision or does not say which one.
 */
export function decision(text) {
  const m = /^\s*\**\s*Decision \(author\b[^)]*\)\s*\**\s*:?\s*([\s\S]*)$/i.exec(String(text || ''));
  if (!m) {
    return null;
  }
  const t = m[1].toLowerCase();
  const no = /\b(recus\w*|reject\w*|n[ãa]o\b|no\b|descart\w*|fecha\w*|close\w*)/.test(t),
    yes = /\b(aceit\w*|accept\w*|aprov\w*|approv\w*|sim\b|yes\b|ok\b|go\b|entra\b)/.test(t);
  return yes === no ? null : yes ? 'accept' : 'reject';
}
/**
 * Decides what to do with each held issue (label {@link HELD}) from the author's comments. The last author decision wins;
 * issues without the label or without a decision produce no action.
 * @param {Array<{ number: number, labels?: Array<{ name: string } | string>, comments?: Array<{ author?: { login?: string }, body?: string }> }>} issues
 *   Issues with their labels and comments.
 * @param {{ author: string }} options `author` is the author's login (an `app/` prefix or `[bot]` suffix is ignored).
 * @returns {Array<{ type: 'admit', n: number } | { type: 'close', n: number, reason: string }>} `admit` removes the label and
 *   puts the issue in Backlog; `close` closes it as "not planned". Empty when nothing was decided.
 */
export function admission(issues, { author }) {
  const out = [];
  for (const i of issues || []) {
    if (!(i.labels || []).some((l) => (l.name ?? l) === HELD)) {
      continue;
    }
    const mine = (i.comments || [])
      .filter((c) => author && norm(c.author?.login) === norm(author))
      .map((c) => decision(c.body))
      .filter(Boolean);
    const d = mine.at(-1);
    if (d === 'accept') {
      out.push({ type: 'admit', n: i.number });
    } else if (d === 'reject') {
      out.push({ type: 'close', n: i.number, reason: 'not planned' });
    }
  }
  return out;
}
