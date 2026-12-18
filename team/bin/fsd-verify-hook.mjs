// fsd-verify-hook.mjs — check after each Stuart edit in the new session (F4.7): a PostToolUse hook, 0 tokens. After
// Edit/Write/MultiEdit on a code file, runs the worktree's tsc (no emit), node --check for .mjs/.js and the file's test (the file
// itself, if it is a test, or its sibling <name>.test.<ext>). Error → { decision: "block", reason } on stdout: claude shows the error to the agent
// right away, before the next tool. Passed → nothing. Only with FSD_RUNNER=session.
//   plan(filePath, { exists }) → { root, steps: [{ name, cmd, args }] } | null    (pure; the runner runs it)
//   verify(input, { run, exists }) → '' | JSON
import { realpathSync } from 'node:fs';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, basename, extname, relative } from 'node:path';

/**
 * A check step: a command with its arguments, and the name shown in the message to the agent.
 *
 * @typedef {{ name: string, cmd: string, args: string[] }} Step
 */
/**
 * The result of a step: `ok` says whether it passed and `out` holds the output; `skipped` says why it did not run.
 *
 * @typedef {{ ok: boolean, out?: string, skipped?: string }} StepResult
 */

const CODE = /\.(ts|tsx|mts|cts|mjs|js)$/;
const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit']);
const rootOf = (f, exists) => {
  let d = dirname(f);
  for (;;) {
    if (exists(join(d, 'package.json'))) {
      return d;
    }
    const up = dirname(d);
    if (up === d) {
      return null;
    }
    d = up;
  }
};
/**
 * Decides what to check after a file edit, without running anything: the project's tsc (for .ts),
 * `node --check` (for JS), check-docs on the file (when the repository has it) and the file's test (the file itself, if
 * it is a test, or its sibling `<name>.test.<ext>`).
 *
 * @param {string | undefined} file The absolute path of the edited file.
 * @param {{ exists?: (path: string) => boolean }} [options] `exists` replaces `existsSync` in tests.
 * @returns {{ root: string, steps: Step[] } | null} The project root (the folder of the nearest package.json) and the
 * steps, in order; `null` when the file is not code or is not in a project.
 * @example
 * plan('/r/team/bin/x.mjs'); // { root: '/r', steps: [{ name: 'node --check', ... }, { name: 'test team/bin/x.test.mjs', ... }] }
 */
export function plan(file, { exists = existsSync } = {}) {
  if (!CODE.test(file || '')) {
    return null;
  }
  const root = rootOf(file, exists);
  if (!root) {
    return null;
  }
  const ext = extname(file),
    ts = /\.(ts|tsx|mts|cts)$/.test(ext),
    isTest = /\.test\.[cm]?[tj]sx?$/.test(file);
  const steps = [];
  const tsc = join(root, 'node_modules', '.bin', 'tsc');
  if (ts && exists(tsc)) {
    const cfg = isTest && exists(join(root, 'tsconfig.test.json')) ? 'tsconfig.test.json' : 'tsconfig.json';
    if (exists(join(root, cfg))) {
      steps.push({ name: `tsc -p ${cfg}`, cmd: tsc, args: ['--noEmit', '-p', join(root, cfg)] });
    }
  }
  if (!ts) {
    steps.push({ name: 'node --check', cmd: process.execPath, args: ['--check', file] });
  }
  // The file's documentation (CONTRIBUTING.md, code documentation section): only in the repository that has check-docs.
  const docs = join(root, 'team', 'setup', 'check-docs');
  if (exists(docs) && exists(join(root, 'node_modules', '.bin', 'eslint'))) {
    steps.push({ name: 'check-docs', cmd: process.execPath, args: [docs, file] });
  }
  const sib = join(dirname(file), `${basename(file, ext)}.test${ext}`);
  const test = isTest ? file : exists(sib) ? sib : null;
  if (test) {
    steps.push({
      name: `test ${relative(root, test)}`,
      cmd: process.execPath,
      args: [...(ts ? ['--import', 'tsx'] : []), '--test', test],
    });
  }
  return { root, steps };
}
// Validation R15: the test and tsc run code the agent wrote, and the hook runs outside the Bash sandbox. So each step runs in a
// bwrap that swaps the subscription credential and the ai-memory tokens for /dev/null (the same ones the profile sandbox denies). Without
// a working bwrap, the check does not run (it warns): never the agent's code outside a sandbox.
/**
 * The files in the user's home that the agent's code must not read during the check: the subscription credential and
 * the ai-memory tokens. Paths relative to HOME.
 */
export const SECRETS = [
  '.claude/.credentials.json',
  '.local/share/ai-memory/auth-token',
  '.local/share/ai-memory/auth-header',
];
/**
 * Wraps a step in a bwrap that swaps each existing {@link SECRETS} file for /dev/null; the rest of the system
 * stays visible as is.
 *
 * @param {Step} step The step to wrap.
 * @param {{ home?: string, exists?: (path: string) => boolean }} [options] `home` is the home to search for secrets in
 * (default: HOME); `exists` replaces `existsSync` in tests.
 * @returns {{ cmd: string, args: string[] }} The `bwrap` command with its arguments, ready to spawn.
 * @example
 * sandboxed({ name: 't', cmd: 'node', args: ['--test', 'a.test.mjs'] }, { home: '/h' });
 * // { cmd: 'bwrap', args: ['--die-with-parent', '--dev-bind', '/', '/', '--ro-bind', '/dev/null', '/h/.claude/.credentials.json', '--', 'node', '--test', 'a.test.mjs'] }
 */
export function sandboxed(step, { home = process.env.HOME, exists = existsSync } = {}) {
  const mask = SECRETS.map((f) => join(home || '/nonexistent', f))
    .filter((f) => exists(f))
    .flatMap((f) => ['--ro-bind', '/dev/null', f]);
  return { cmd: 'bwrap', args: ['--die-with-parent', '--dev-bind', '/', '/', ...mask, '--', step.cmd, ...step.args] };
}
const defaultRun = (s, root) => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^FSD_/.test(k))); // the test does not see the role's state
  delete env.NODE_TEST_CONTEXT; // a node --test inside another would become a child and exit 0
  const w = sandboxed(s);
  const r = spawnSync(w.cmd, w.args, { cwd: root, encoding: 'utf8', timeout: 120000, env });
  const out = `${r.stdout || ''}${r.stderr || ''}${r.error ? r.error.message : ''}`;
  if (r.error || (/^bwrap: /m.test(r.stderr || '') && r.status !== 0 && !r.stdout)) {
    const code = /** @type {NodeJS.ErrnoException | undefined} */ (r.error)?.code;
    return {
      ok: true,
      skipped: `no sandbox to run the check (${(code || (r.stderr || '').split('\n')[0]).toString().slice(0, 80)})`,
    };
  }
  return { ok: r.status === 0, out };
};
// From the test, only what says what failed (the full TAP blows the context).
const brief = (name, out) => {
  const l = out.split('\n').filter((x) => x.trim());
  const keep = /^test /.test(name)
    ? l.filter((x) => /not ok|Error|error:|expected|actual|\+ |- |at .*\.(ts|mjs|js):\d+/.test(x))
    : l;
  return (keep.length ? keep : l).slice(0, 30).join('\n');
};
/**
 * Runs the check for an edit from the PostToolUse hook input and tells claude what to do.
 *
 * @param {{ tool_name?: string, tool_input?: { file_path?: string } } | null} input The hook input, already read from stdin.
 * @param {{ run?: (step: Step, root: string) => StepResult, exists?: (path: string) => boolean }} [options] `run` runs
 * a step (default: in bwrap, without the FSD_* variables); `exists` replaces `existsSync` in tests.
 * @returns {string} `''` when there is nothing to say (another tool, a file that is not code, everything passed); otherwise
 * the JSON for stdout: `decision: "block"` with the errors of each failed step, or a warning when the check could
 * not run.
 */
export function verify(input, { run = defaultRun, exists = existsSync } = {}) {
  if (!EDIT_TOOLS.has(input?.tool_name)) {
    return '';
  }
  const p = plan(input?.tool_input?.file_path, { exists });
  if (!p || !p.steps.length) {
    return '';
  }
  const bad = [];
  const skipped = [];
  for (const s of p.steps) {
    const r = run(s, p.root);
    if (r.skipped) {
      skipped.push(`${s.name}: ${r.skipped}`);
    } else if (!r.ok) {
      bad.push(`## ${s.name}\n${brief(s.name, r.out)}`);
    }
  }
  if (!bad.length) {
    return skipped.length
      ? JSON.stringify({
          hookSpecificOutput: {
            hookEventName: 'PostToolUse',
            additionalContext: `The post-edit check did not run (${skipped.join('; ')}): run the file's tests through Bash before delivering.`,
          },
        })
      : '';
  }
  return JSON.stringify({
    decision: 'block',
    reason: `The check after editing ${relative(p.root, input.tool_input.file_path)} failed (fix it before going on):\n\n${bad.join('\n\n')}`,
  });
}
import { fileURLToPath } from 'node:url';
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.env.FSD_RUNNER !== 'session') {
    process.exit(0);
  }
  let raw = '';
  process.stdin
    .on('data', (d) => {
      raw += d;
    })
    .on('end', () => {
      let input = null;
      try {
        input = JSON.parse(raw);
      } catch {
        process.exit(0);
      }
      const out = verify(input);
      if (out) {
        process.stdout.write(out + '\n');
      }
      process.exit(0);
    });
}
