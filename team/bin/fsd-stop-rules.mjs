// fsd-stop-rules.mjs — the rules of the Stop hook (fsd-stop-guard): does the end of the agent's last message ask the author for something? Pure, tested.
//   lastMessageText(input, readFile)  the message: input.last_assistant_message, else the text blocks of the last `assistant` entry of transcript_path
//   tailOf(text)                      the end: last 3 non-empty lines, up to 400 characters, without markdown marks or code fences
//   asksAuthor(tail, rules)           true: the last line ends in "?", or matches a pattern of redirects.json → stopAsks / authorAsks
import { readFileSync } from 'node:fs';

/**
 * The agent's last message: input.last_assistant_message, else the text blocks of the last `assistant` entry of transcript_path.
 * @param {{ last_assistant_message?: string, transcript_path?: string }} input the Stop hook input.
 * @param {(path: string) => string} [readFile] reads the transcript (swapped in tests).
 * @returns {string} the message text, or '' when there is none.
 */
export function lastMessageText(input, readFile = (p) => readFileSync(p, 'utf8')) {
  if (typeof input?.last_assistant_message === 'string' && input.last_assistant_message.trim()) {
    return input.last_assistant_message;
  }
  const path = input?.transcript_path;
  if (typeof path !== 'string' || !path) {
    return '';
  }
  let lines;
  try {
    lines = readFile(path).split('\n');
  } catch {
    return '';
  }
  for (let i = lines.length - 1; i >= 0; i--) {
    let e;
    try {
      e = JSON.parse(lines[i]);
    } catch {
      continue;
    }
    if (e?.type !== 'assistant') {
      continue;
    }
    const c = e.message?.content;
    const text =
      typeof c === 'string'
        ? c
        : Array.isArray(c)
          ? c
              .filter((b) => b?.type === 'text' && typeof b.text === 'string')
              .map((b) => b.text)
              .join('\n')
          : '';
    if (text.trim()) {
      return text;
    } // an entry with only tool_use is not the final message: go on to the previous one
  }
  return '';
}

export function tailOf(text) {
  const lines = String(text || '')
    .split('\n')
    .filter((l) => !/^\s*```/.test(l))
    .map((l) =>
      l
        .replace(/[*_`#>]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean);
  return lines.slice(-3).join('\n').slice(-400);
}

export function asksAuthor(tail, rules = {}) {
  const lines = String(tail || '')
    .split('\n')
    .filter((l) => l.trim());
  if (!lines.length) {
    return false;
  }
  if (/\?$/.test(lines[lines.length - 1].replace(/[*_\s]+$/, ''))) {
    return true;
  }
  for (const p of [...(rules.stopAsks || []), ...(rules.authorAsks || [])]) {
    try {
      if (new RegExp(p, 'i').test(tail)) {
        return true;
      }
    } catch {}
  }
  return false;
}
