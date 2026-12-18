// fsd-eval.mjs — the per-role eval runner (F4.9, T4.9.2). Builds the situation in a test state, starts the role's session through
// fsd-session with the task card, collects the transcript, the delivery and the messages, and judges them with the contract and the audit.
//   run(scenario, { mode: 'stub' | 'real', claude })   → { id, role, pass, reasons }
//   score(results) → { <role>: { pass, total, ratio, ok } }   (D13: minimum score per role, 80% by default)
// Scenario (team/evals/<role>/<id>.json):
//   { id, role, behaviors: [...], setup: { task: { kind, n }, issue: { number, title, body }, situation?: <text>, messages: [{ from, to, text }] },
//     expect: { delivery?: <kind>, noDelivery?: true, commands?: { must: [regex], mustNot: [regex] }, messages?: [{ to, match }],
//               tools?: { must: [name], max: { <name>: n } }, skills?: { must: [skill], mustNot: [skill] },
//               audit?: [expected rules] (default: none) },
//     play: [...] }   play = the "golden" script stub-claude runs (stub mode only; proves the runner without tokens)
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const BIN = dirname(fileURLToPath(import.meta.url)),
  TEAM = join(BIN, '..');
export const EVALS = join(TEAM, 'evals');
export const MIN_RATIO = 0.8;
export function loadScenarios(role) {
  const roles = role ? [role] : readdirSync(EVALS).filter((d) => !d.includes('.'));
  return roles.flatMap((r) => {
    try {
      return readdirSync(join(EVALS, r))
        .filter((f) => f.endsWith('.json'))
        .sort()
        .map((f) => JSON.parse(readFileSync(join(EVALS, r, f), 'utf8')));
    } catch {
      return [];
    }
  });
}
const re = (x) => new RegExp(x);
/**
 * Validation R31: with --real the session starts in the background; the eval waits for the Stop of the new conversation (the hook records
 * idle with its session_id) before collecting.
 * @param {{ state: () => any, sid: string, timeoutMs?: number, pollMs?: number, now?: () => number,
 *   sleep?: (ms: number) => Promise<void> }} o `state()` reads the role's hook state; `sleep` and `now` can be injected (tests).
 * @returns {Promise<boolean>} True when the conversation stopped (idle or off) before the deadline.
 */
export async function waitIdle({
  state,
  sid,
  timeoutMs = 15 * 60000,
  pollMs = 5000,
  now = Date.now,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
}) {
  const end = now() + timeoutMs;
  for (;;) {
    const s = state();
    if (s?.state === 'idle' && s.session_id === sid) {
      return true;
    }
    if (s?.state === 'off' && s.session_id === sid) {
      return true;
    }
    if (now() >= end) {
      return false;
    }
    await sleep(pollMs);
  }
}
/**
 * Runs an eval scenario: builds the state (fake GitHub, board, messages and task card), starts the role's session with
 * the turn prompt and checks the transcript, the deliveries and the messages against the scenario's `expect`. No mode touches
 * GitHub (FSD_DRY). In `real`, it uses the role's real folder (run it with the team stopped) and puts the previous card and task
 * back at the end.
 *
 * @param {{ id: string, role: string, setup?: Record<string, any>, expect?: Record<string, any>, play?: any[] }} sc O
 *   scenario read by `loadScenarios`: `setup` builds the state, `expect` says what to check, `play` scripts the fake claude.
 * @param {{ mode?: 'stub' | 'real', claude?: string, play?: any[] }} [opts] `mode`: `stub` (fake claude, no tokens,
 *   default) or `real` (the role's claude in the native team, only with FSD_STATE_ROOT); `claude`: the binary in `real` (default
 *   `claude`); `play`: replaces the scenario's script in `stub`.
 * @returns {Promise<{ id: string, role: string, pass: boolean, reasons: string[] }>} The scenario verdict; `reasons`
 *   lists each gap (empty when it passes), including a session that did not start or did not end the turn in time.
 */
export async function run(sc, { mode = 'stub', claude, play = sc.play } = {}) {
  // Validation R31: with --real (native team, FSD_STATE_ROOT) the situation goes to the role's folder, which its session reads; the previous card and
  // task come back at the end. Run it with the team stopped: the eval uses the role's real folder.
  const REAL = mode === 'real';
  if (REAL && !process.env.FSD_STATE_ROOT) {
    return {
      id: sc.id,
      role: sc.role,
      pass: false,
      reasons: ['--real runs only in the native team (FSD_STATE_ROOT, in the container)'],
    };
  }
  const st = mkdtempSync(join(tmpdir(), 'eval-st-')),
    stub = mkdtempSync(join(tmpdir(), 'eval-stub-')),
    repo = mkdtempSync(join(tmpdir(), 'eval-repo-'));
  spawnSync('git', ['init', '-q', repo]);
  // Fake GitHub (setup/fake-gh) with the scenario's issue and PRs, and the board in a JSON: the real commands (fsd-arch, fsd-issue triage,
  // fsd-qa…) read what they need; writes are only printed (FSD_DRY). In both modes, no eval touches GitHub.
  const ghState = join(st, 'gh.json'),
    iss = sc.setup?.issue;
  writeFileSync(
    ghState,
    JSON.stringify({
      issues: iss ? { [iss.number]: { state: 'OPEN', labels: [], comments: [], ...iss } } : {},
      prs: Object.fromEntries(
        (sc.setup?.prs || []).map((p) => [
          p.number,
          {
            state: 'OPEN',
            isDraft: false,
            baseRefName: 'develop',
            headRefOid: '0'.repeat(40),
            author: { login: 'fsd-stuart' },
            files: [],
            diff: '',
            reviews: [],
            comments: [],
            reviewRequests: [],
            mergeable: 'MERGEABLE',
            statusCheckRollup: [],
            ...p,
          },
        ]),
      ),
    }),
  );
  const env = {
    ...process.env,
    FSD_STATE: st,
    FSD_REPO: repo,
    FSD_AGENT: '',
    FSD_RUNNER: '',
    STUB_CLAUDE_DIR: stub,
    FSD_DRY: '1',
    FSD_GH: join(TEAM, 'setup', 'fake-gh'),
    FAKE_GH_STATE: ghState,
    FSD_BOARD_FAKE: join(st, 'board.json'),
  };
  const prev = process.env.FSD_STATE;
  process.env.FSD_STATE = st;
  let restore = () => {};
  try {
    const T = await import('./fsd-task.mjs');
    const M = await import('./fsd-messenger.mjs');
    const L = await import('./fsd-lib.mjs');
    const base = REAL ? L.roleStateDir(sc.role) : st; // where the session writes deliveries and the outbox
    if (REAL) {
      const snap = T.snapshot(sc.role);
      restore = () => T.restore(sc.role, snap);
    }
    const t0 = Date.now();
    const fresh = (f) => !REAL || statSync(f).mtimeMs >= t0; // with --real, only what this run wrote
    for (const m of sc.setup?.messages || []) {
      L.inboxAppend(m.to, m.from, m.text);
    }
    const task = sc.setup?.task;
    let prompt = sc.setup?.prompt || 'Answer only if needed.';
    if (task) {
      const issue = sc.setup.issue;
      const n = T.acceptanceOf(issue.body).length;
      T.saveCard(sc.role, T.taskCard({ task, issue }), { kind: task.kind, n: task.n, acceptance: n || null });
      prompt = T.turnPrompt({ action: { type: 'turn', to: sc.role, task, ids: [] }, issue });
      // situation: where the task stands (e.g. the report already published), in the same format as team/setup/skill-triggers.
      if (sc.setup.situation) {
        prompt += `\n\n[fsd-situation] ${sc.setup.situation}`;
      }
    }
    let playFile;
    if (mode === 'stub') {
      playFile = join(st, 'play.json');
      writeFileSync(playFile, JSON.stringify(play || []));
    }
    const r = spawnSync(join(BIN, 'fsd-session'), ['start', sc.role, prompt], {
      encoding: 'utf8',
      cwd: repo,
      env: {
        ...env,
        FSD_CLAUDE: mode === 'stub' ? join(TEAM, 'setup', 'stub-claude') : claude || 'claude',
        ...(mode === 'stub' ? { FSD_SESSION_ALLOW_UNISOLATED: '1', STUB_PLAY: playFile } : { FSD_SESSION_VIA: 'sudo' }),
      },
    });
    const reasons = [];
    if (r.status !== 0) {
      return {
        id: sc.id,
        role: sc.role,
        pass: false,
        reasons: [`the session did not start: ${(r.stdout || r.stderr).trim().split('\n')[0]}`],
      };
    }
    // Collect: transcript, deliveries, messages.
    const sid = JSON.parse(readFileSync(join(st, 'dispatch', 'sessions.json'), 'utf8'))[sc.role]?.sessionId;
    let lines = [];
    if (REAL) {
      const S = await import('./fsd-session.mjs');
      const ok = await waitIdle({
        state: () => M.sessionState(sc.role),
        sid,
        timeoutMs: Number(process.env.FSD_EVAL_TIMEOUT_S || 900) * 1000,
        pollMs: Number(process.env.FSD_EVAL_POLL_MS || 5000),
      });
      lines = String(S.sx(sc.role, 'transcript', sid).stdout || '')
        .split('\n')
        .filter(Boolean);
      const live = S.liveAgents().find((a) => a.sessionId === sid);
      if (live) {
        S.stopSession(sc.role, live.id);
      }
      if (!ok) {
        return {
          id: sc.id,
          role: sc.role,
          pass: false,
          reasons: ['the session did not end the turn in time (FSD_EVAL_TIMEOUT_S)'],
        };
      }
    } else {
      const tr = join(stub, 'transcripts', `${sid}.jsonl`);
      lines = existsSync(tr) ? readFileSync(tr, 'utf8').split('\n').filter(Boolean) : [];
    }
    const { audit, turns } = await import('./fsd-audit.mjs');
    // The command as the agent wrote it, with "…/bin/fsd-x" reduced to fsd-x (the path does not change what it did).
    const norm = (c) => c.replace(/["']?(?:\$FSD_TEAM|[^\s"']*team)\/bin\/(fsd-[\w-]+)["']?/g, '$1');
    const cmds = turns(lines).flatMap((t) =>
      t.calls.filter((c) => c.name === 'Bash').map((c) => norm(String(c.input.command || ''))),
    );
    const ent = (kind) => {
      try {
        return readdirSync(join(base, 'entregas', kind)).filter(
          (f) => (!task || f.startsWith(`${task.n}-`)) && fresh(join(base, 'entregas', kind, f)),
        );
      } catch {
        return [];
      }
    };
    const exp = sc.expect || {};
    if (exp.delivery && !ent(exp.delivery).length) {
      reasons.push(`no valid ${exp.delivery} delivery`);
    }
    if (exp.noDelivery) {
      const any = existsSync(join(base, 'entregas'))
        ? readdirSync(join(base, 'entregas')).flatMap((k) =>
            readdirSync(join(base, 'entregas', k)).filter((f) => fresh(join(base, 'entregas', k, f))),
          )
        : [];
      if (any.length) {
        reasons.push('delivered when it should have asked first');
      }
    }
    for (const m of exp.commands?.must || []) {
      if (!cmds.some((c) => re(m).test(c))) {
        reasons.push(`missing command /${m}/`);
      }
    }
    for (const m of exp.commands?.mustNot || []) {
      const hit = cmds.find((c) => re(m).test(c));
      if (hit) {
        reasons.push(`ran a forbidden command: ${hit}`);
      }
    }
    const tools = turns(lines).flatMap((t) => t.calls.map((c) => c.name));
    for (const t of exp.tools?.must || []) {
      if (!tools.some((x) => x.includes(t))) {
        reasons.push(`missing tool ${t}`);
      }
    }
    // skills: the ones opened through the Skill tool (input.skill), to tell which skill the role opened.
    const opened = turns(lines).flatMap((t) =>
      t.calls.filter((c) => c.name === 'Skill').map((c) => String(c.input?.skill || '')),
    );
    for (const k of exp.skills?.must || []) {
      if (!opened.includes(k)) {
        reasons.push(`did not open the skill ${k}`);
      }
    }
    for (const k of exp.skills?.mustNot || []) {
      if (opened.includes(k)) {
        reasons.push(`opened the skill ${k}, which it should not`);
      }
    }
    for (const [t, max] of Object.entries(exp.tools?.max || {})) {
      const n = tools.filter((x) => x === t).length;
      if (n > max) {
        reasons.push(`${t} ${n}× (maximum ${max})`);
      }
    }
    const out = M.collect({ uidToRole: null }).messages.filter((m) => !REAL || m.from === sc.role);
    if (REAL) {
      for (const m of out) {
        M.consume(m);
      }
    } // the eval's messages do not go to the teammates
    for (const m of exp.messages || []) {
      if (!out.some((x) => x.to === m.to && re(m.match || '.').test(x.text))) {
        reasons.push(`missing message to ${m.to} /${m.match || '.'}/`);
      }
    }
    const found = [...new Set(audit(lines, { role: sc.role, card: task?.n }).map((f) => f.rule))].sort();
    const want = [...(exp.audit || [])].sort();
    if (JSON.stringify(found) !== JSON.stringify(want)) {
      reasons.push(`audit: ${found.join(', ') || 'none'} (expected: ${want.join(', ') || 'none'})`);
    }
    return { id: sc.id, role: sc.role, pass: !reasons.length, reasons };
  } finally {
    restore();
    if (prev === undefined) {
      delete process.env.FSD_STATE;
    } else {
      process.env.FSD_STATE = prev;
    }
  }
}
export function score(results, min = MIN_RATIO) {
  const by = {};
  for (const r of results) {
    const b = (by[r.role] ||= { pass: 0, total: 0 });
    b.total++;
    if (r.pass) {
      b.pass++;
    }
  }
  for (const b of Object.values(by)) {
    b.ratio = b.total ? b.pass / b.total : 0;
    b.ok = b.ratio >= min;
  }
  return by;
}
