// fsd-native-guard.mjs — the PreToolUse guard of the new session (F4.2, T4.2.2). The Claude Code deny matches the command as written;
// here the command is opened along the known ways around it and each piece goes through the same role deny:
//   bash/sh/zsh -c '…' · eval … · $(…) and `…` · env [-i] [VAR=…] cmd · VAR=… cmd · prefixes (timeout N, nohup, nice, command,
//   exec, time, stdbuf, xargs) · variables assigned on the same line (X=git; $X push --force)
//   Monitor, ListAgents and SendMessage: always denied.
//   unwrap(cmd) → [pieces] · rulesFor(role) / repoRulesFor(role) → Bash(...) rules · decide({ tool_name, tool_input }, rules) → null | reason
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deniedBy } from './fsd-audit.mjs';

const TEAM = join(dirname(fileURLToPath(import.meta.url)), '..');
export const BLOCKED_TOOLS = ['Monitor', 'ListAgents', 'SendMessage'];
const PREFIX =
  /^(?:timeout(?:\s+-\S+)*\s+\S+|nohup|nice(?:\s+-n\s*\S+)?|command|builtin|exec|time|stdbuf(?:\s+-\S+)*|xargs(?:\s+-\S+)*)\s+/;
const segments = (cmd) =>
  String(cmd)
    .split(/&&|\|\||;|\||\n/)
    .map((s) => s.trim())
    .filter(Boolean);
const unquote = (x) => {
  const t = x.trim();
  return (t.startsWith("'") && t.endsWith("'")) || (t.startsWith('"') && t.endsWith('"')) ? t.slice(1, -1) : t;
};
/**
 * Every command a shell line can run: the line itself, its simple commands without prefixes (VAR=, env, timeout, ...),
 * and what $(…), backticks and bash -c open, recursively.
 * @param {string} cmd The command line.
 * @param {number} [depth] Recursion depth (stops after 5).
 * @returns {string[]} The commands found, without duplicates.
 */
export function unwrap(cmd, depth = 0) {
  if (depth > 5) {
    return [String(cmd)];
  }
  const out = new Set([String(cmd).trim()]);
  const vars = {};
  for (const m of String(cmd).matchAll(/(?:^|[;&|\s])([A-Za-z_][A-Za-z0-9_]*)=("[^"]*"|'[^']*'|[^\s;&|]+)/g)) {
    vars[m[1]] = unquote(m[2]);
  }
  const expand = (s) => s.replace(/\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?/g, (all, v) => (v in vars ? vars[v] : all));
  const subs = [...String(cmd).matchAll(/\$\(([^()]*)\)|`([^`]*)`/g)].map((m) => m[1] ?? m[2]);
  for (const sub of subs) {
    for (const x of unwrap(sub, depth + 1)) {
      out.add(x);
    }
  }
  for (let seg of segments(cmd)) {
    seg = expand(seg);
    for (let i = 0; i < 6; i++) {
      // strips layers: VAR=…, env, prefixes
      const before = seg;
      seg = seg.replace(/^(?:[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|\S+)\s+)+/, '');
      seg = seg.replace(/^env(?:\s+-i|\s+-u\s+\S+|\s+[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|\S+))*\s+/, '');
      seg = seg.replace(PREFIX, '');
      if (seg === before) {
        break;
      }
    }
    out.add(seg);
    const c =
      /^(?:bash|sh|zsh|dash)(?:\s+-[A-Za-z]+)*?\s+-[A-Za-z]*c[A-Za-z]*\s+([\s\S]+)$/.exec(seg) ||
      /^eval\s+([\s\S]+)$/.exec(seg); // -c, -lc, -ec…
    if (c) {
      for (const x of unwrap(unquote(c[1]), depth + 1)) {
        out.add(x);
      }
    }
  }
  return [...out].filter(Boolean);
}
const bashRules = (files) =>
  files.flatMap((f) => {
    try {
      return (JSON.parse(readFileSync(f, 'utf8')).permissions?.deny || [])
        .map((r) => /^Bash\((.*)\)$/.exec(r)?.[1])
        .filter(Boolean);
    } catch {
      return [];
    }
  });
/**
 * The role's Bash rules from the repository files only (the sum fsd-users puts together in the profile).
 * @param {string} role The role.
 * @returns {ReturnType<typeof bashRules>} The allow and deny rules.
 */
export const repoRulesFor = (role) =>
  bashRules([
    join(TEAM, 'claude-settings.json'),
    join(TEAM, 'agents', role, 'claude', 'settings.json'),
    join(TEAM, 'agents', role, 'claude', 'settings.session.json'),
  ]);
/**
 * The role's Bash rules: root's profile (in the container) or, outside it, the repository's.
 * @param {string} role The role.
 * @returns {ReturnType<typeof bashRules>} The allow and deny rules.
 */
export function rulesFor(role) {
  const prof = `/etc/fsd/profiles/${role}/settings.json`;
  return existsSync(prof) ? bashRules([prof]) : repoRulesFor(role);
}
// F2.5: Bob's fsd-qa runs outside the Bash sandbox (sandbox.excludedCommands; the sudo for fsd-run does not run with no_new_privs). So
// the exception does not become a door, a command that mentions fsd-qa only passes alone: `fsd-qa <sub> <args>` with no shell operator.
// Validation R21: no heredoc (a body line equal to the terminator closes the input and the rest becomes a command outside the sandbox);
// an item with more than one command goes in a file, `fsd-qa run <k> --file <f>`, and the body goes to fsd-run (another user, clean env).
const QA = /(^|[\s;&|(`/])fsd-qa(\s|$)/;
const SHELL_OPS = /[;&|`<>\n]|\$\(/;
/**
 * Whether a command that mentions fsd-qa stands alone on the line (a command without fsd-qa always passes).
 *
 * @param {string} cmd The Bash command.
 * @returns {boolean} False when fsd-qa comes with a shell operator or an unknown subcommand.
 */
export function qaAlone(cmd) {
  const c = String(cmd).trim();
  if (!QA.test(c)) {
    return true;
  }
  return /^(?:\S*\/)?fsd-qa\s+(prep|run|wait|key|verdict|finish|bug|clean)(\s|$)/.test(c) && !SHELL_OPS.test(c);
}
/**
 * The guard decision for one tool call.
 *
 * @param {{ tool_name?: string, tool_input?: { command?: string } }} input The PreToolUse hook input.
 * @param {string[]} rules The role's Bash deny rules (rulesFor).
 * @returns {string | null} The deny reason, or null to allow.
 */
export function decide(input, rules) {
  if (BLOCKED_TOOLS.includes(input.tool_name)) {
    return `${input.tool_name} does not exist in the native team session: talk to the teammate with fsd-say; the supervisor wakes whoever is needed.`;
  }
  if (input.tool_name !== 'Bash') {
    return null;
  }
  const cmd = String(input.tool_input?.command || '');
  if (!qaAlone(cmd)) {
    return 'denied: fsd-qa runs outside the sandbox and only passes alone on the line (no ;, &&, |, $( ), redirection or other command). An item with more than one command: write it to a file (Write) and run fsd-qa run <k> --file <file>.';
  }
  for (const piece of unwrap(cmd)) {
    const r = deniedBy(piece, rules);
    if (r) {
      return `denied: "${piece.slice(0, 120)}" matches Bash(${r})${piece !== cmd.trim() ? ' (inside a workaround)' : ''}. If the command is needed, open an issue for the author to allow it by PR.`;
    }
  }
  return null;
}
