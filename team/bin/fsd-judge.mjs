// fsd-judge.mjs — the judge session (F1.7), no I/O on import. fsd-judge uses it; the tests call it directly.
//   judgeArgs({ stateDir })   claude -p argv: read only, no git rule at all (git log/show/diff --output write
//                             a file, A7), --settings denying secrets, --json-schema with the judge-prompt.md contract
//   runSession(o)             runs the session; at the deadline sends SIGINT, after graceMs SIGTERM and, last, SIGKILL
//   answerOf(stdout)          the answer object: structured_output (--json-schema), else result, else the text
const str = { type: 'string', minLength: 1 };
const agent = { type: 'string', enum: ['mel', 'kevin', 'stuart', 'bob'] };
const obj = (properties) => ({
  type: 'object',
  additionalProperties: false,
  required: Object.keys(properties),
  properties,
});
export const JUDGE_SCHEMA = obj({
  facts: { type: 'array', items: obj({ agent, asks: str, why: str, evidence: str }) },
  rule: obj({ owner: { type: 'string', enum: ['mel', 'kevin', 'author'] }, source: str, text: str }),
  verdict: obj({
    continue: obj({ agent, instruction: str }),
    wait: { type: 'array', items: obj({ agent, reason: str }) },
  }),
  confidence: { type: 'string', enum: ['high', 'low'] },
  overrides_author: { type: 'boolean' },
  reserved: { type: 'boolean' },
});
/**
 * The `--settings` of the judge session. Reading is forbidden for the team state (App keys, tokens, boxes), gh/ssh/claude
 * credentials and secret files (the Read rules also apply to Grep and Glob); editing, the web, subagents, git, curl, wget,
 * cat, env and printenv are denied too. Hooks are disabled.
 * @param {string} stateDir Absolute path of the team state, denied for reading with everything under it.
 * @returns {{ permissions: { deny: string[] }, disableAllHooks: true }} The settings object, deny rules without duplicates.
 */
export function judgeSettings(stateDir) {
  const abs = (p) => `Read(/${p.replace(/\/+$/, '')}/**)`; // "//path" = absolute
  const deny = [
    abs(stateDir),
    'Read(~/.config/fsd-agents/**)',
    'Read(~/.config/gh/**)',
    'Read(~/.ssh/**)',
    'Read(~/.claude/**)',
    'Read(~/.claude.json)',
    'Read(**/*.pem)',
    'Read(**/*.key)',
    'Read(**/.env)',
    'Read(**/.env.*)',
    'Read(**/*token*)',
    'Read(**/*secret*)',
    'Edit',
    'Write',
    'NotebookEdit',
    'WebFetch',
    'WebSearch',
    'Agent',
    'Bash(git:*)',
    'Bash(curl:*)',
    'Bash(wget:*)',
    'Bash(cat:*)',
    'Bash(env:*)',
    'Bash(printenv:*)',
  ];
  return { permissions: { deny: [...new Set(deny)] }, disableAllHooks: true };
}
export const JUDGE_ALLOW = [
  'Read',
  'Grep',
  'Glob',
  'Bash(gh pr view:*)',
  'Bash(gh pr diff:*)',
  'Bash(gh issue view:*)',
];
export const JUDGE_DENY = ['Edit', 'Write', 'NotebookEdit', 'Agent', 'WebFetch', 'WebSearch'];
export function judgeArgs({ stateDir }) {
  return [
    '-p',
    '--model',
    'sonnet',
    '--effort',
    'medium',
    '--no-session-persistence',
    '--permission-mode',
    'dontAsk',
    '--settings',
    JSON.stringify(judgeSettings(stateDir)),
    '--json-schema',
    JSON.stringify(JUDGE_SCHEMA),
    '--output-format',
    'json',
    '--tools',
    'Read,Grep,Glob,Bash',
    '--allowedTools',
    ...JUDGE_ALLOW,
    '--disallowedTools',
    ...JUDGE_DENY,
  ];
}
/**
 * Extracts the judge's answer from the output of `claude -p --output-format json`, which returns
 * `{ result, structured_output, is_error }`.
 * @param {string | null | undefined} stdout The session's stdout.
 * @returns {object | string | null} `structured_output` when it is an object (`--json-schema`), else `result` when it is
 *   text; `null` on a model error (`is_error`) or when neither is usable; the trimmed stdout itself when it is not that JSON.
 */
export function answerOf(stdout) {
  const t = String(stdout || '').trim();
  try {
    const j = JSON.parse(t);
    if (j && typeof j === 'object' && ('structured_output' in j || 'result' in j || 'is_error' in j)) {
      if (j.is_error) {
        return null;
      }
      if (j.structured_output && typeof j.structured_output === 'object') {
        return j.structured_output;
      }
      return typeof j.result === 'string' ? j.result : null;
    }
  } catch {}
  return t;
}
// Deadline: SIGINT first (claude closes the session), SIGTERM after graceMs, SIGKILL after another graceMs.
import { spawn } from 'node:child_process';
export function runSession({ bin, args, input = '', cwd, env, timeoutMs, graceMs = 10000 }) {
  return new Promise((resolve) => {
    let out = '';
    const signals = [];
    let timedOut = false;
    const timers = [];
    let p;
    try {
      p = spawn(bin, args, { cwd, env, stdio: ['pipe', 'pipe', 'ignore'] });
    } catch (e) {
      resolve({ error: e, signals, timedOut, stdout: '' });
      return;
    }
    const send = (sig) => {
      if (p.exitCode === null && p.signalCode === null) {
        signals.push(sig);
        try {
          p.kill(sig);
        } catch {}
      }
    };
    timers.push(
      setTimeout(() => {
        timedOut = true;
        send('SIGINT');
        timers.push(
          setTimeout(() => {
            send('SIGTERM');
            timers.push(setTimeout(() => send('SIGKILL'), graceMs));
          }, graceMs),
        );
      }, timeoutMs),
    );
    p.stdout.on('data', (b) => {
      if (out.length < 64 << 20) {
        out += b;
      }
    });
    p.stdin.on('error', () => {});
    p.stdin.end(input);
    p.on('error', (e) => {
      timers.forEach(clearTimeout);
      resolve({ error: e, signals, timedOut, stdout: out });
    });
    p.on('close', (status, signal) => {
      timers.forEach(clearTimeout);
      resolve({ status, signal, signals, timedOut, stdout: out });
    });
  });
}
