// fsd-redirects.mjs — "denied action → team command". No side effects on import (like fsd-stages.mjs).
// Single source: team/redirects.json. Readers: the fsd-redirect-hook hook (redirect), fsd-stop-guard (authorAsks) and the block generated
// in common/redirects.md (table, between the markers). The hook only DENIES and names the command; it never becomes an allow.
//   redirect(command, ctx) → null | { id, command, reason }   command = null when the entry only advises ({ say })
//   table() → the Markdown table            tokenize(command) → segments (one per simple command)
//   ctx (all optional): { agent, cwd, isMain(cwd), worktree(cwd), prOfBranch(cwd), issueOfBranch(cwd) }
// The command line (fsd-redirects --test [file] | --write | --check | --table) is in main().
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SOURCE = join(HERE, '..', 'redirects.json');
const TEAM_MD = process.env.FSD_REDIRECTS_MD || join(HERE, '..', 'common', 'redirects.md');
const FIXTURES = join(HERE, '..', 'docs', 'redirect-fixtures.tsv');
export const START = '<!-- redirects:start -->';
export const END = '<!-- redirects:end -->';

export const load = (file = SOURCE) => JSON.parse(readFileSync(file, 'utf8'));

// ── Tokenization ─────────────────────────────────────────────────────────────
/**
 * Splits the line into simple commands (&&, ||, ;, |, &, newline, parentheses) outside quotes. A quoted argument is a
 * single token; a heredoc body is dropped; $(…) and backticks inside quotes are not opened. Matching is by token, never by substring.
 * @param {string} command The shell command line.
 * @returns {string[][]} One array of tokens per simple command.
 */
export function tokenize(command) {
  const s = String(command ?? '');
  const segs = [];
  let toks = [];
  let cur = '';
  let has = false;
  let q = null;
  const pending = []; // heredoc delimiters waiting for the end of the line
  const endTok = () => {
    if (has) {
      toks.push(cur);
    }
    cur = '';
    has = false;
  };
  const endSeg = () => {
    endTok();
    if (toks.length) {
      segs.push(toks);
    }
    toks = [];
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q === "'") {
      if (c === "'") {
        q = null;
      } else {
        cur += c;
      }
      continue;
    }
    if (q === '"') {
      if (c === '"') {
        q = null;
      } else if (c === '\\' && i + 1 < s.length && '"\\$`'.includes(s[i + 1])) {
        cur += s[++i];
      } else {
        cur += c;
      }
      continue;
    }
    if (c === "'" || c === '"') {
      q = c;
      has = true;
      continue;
    }
    if (c === '\\') {
      if (i + 1 < s.length) {
        cur += s[++i];
        has = true;
      }
      continue;
    }
    // Here-string (<<<): not a heredoc; read as one, it hid the commands of the next lines from the hook.
    if (c === '<' && s[i + 1] === '<' && s[i + 2] === '<') {
      cur += '<<<';
      has = true;
      i += 2;
      continue;
    }
    if (c === '<' && s[i + 1] === '<') {
      let j = i + 2;
      if (s[j] === '-') {
        j++;
      }
      while (s[j] === ' ' || s[j] === '\t') {
        j++;
      }
      let w = '';
      let qq = null;
      for (; j < s.length; j++) {
        const d = s[j];
        if (qq) {
          if (d === qq) {
            qq = null;
          } else {
            w += d;
          }
        } else if (d === "'" || d === '"') {
          qq = d;
        } else if (/[\s;&|()<>]/.test(d)) {
          break;
        } else {
          w += d;
        }
      }
      if (w) {
        pending.push(w);
        endTok();
        i = j - 1;
        continue;
      }
    }
    if (c === '\n') {
      endSeg();
      if (pending.length) {
        let rest = s.slice(i + 1);
        for (const d of pending.splice(0)) {
          const lines = rest.split('\n');
          let k = 0;
          while (k < lines.length && lines[k].trim() !== d) {
            k++;
          }
          rest = lines.slice(k + 1).join('\n');
        }
        i = s.length - rest.length - 1;
      }
      continue;
    }
    if (c === ';' || c === '|' || c === '(' || c === ')') {
      endSeg();
      continue;
    }
    if (c === '&') {
      if (s[i - 1] === '>' || s[i + 1] === '>') {
        cur += c;
        has = true;
      } else {
        endSeg();
      }
      continue;
    }
    if (c === ' ' || c === '\t') {
      endTok();
      continue;
    }
    cur += c;
    has = true;
  }
  endSeg();
  return segs;
}

const WRAPPERS = new Set(['rtk', 'sudo', 'time', 'command', 'exec', 'env', 'nohup', 'nice']);
const ENV = /^[A-Za-z_][A-Za-z0-9_]*=/;

// Strips what comes before the program (VAR=x, rtk [bypass], sudo, time, env…) and the program's path (/usr/bin/gh, ./git).
function peel(toks) {
  let t = toks.slice();
  for (;;) {
    if (!t.length) {
      return t;
    }
    if (ENV.test(t[0])) {
      t.shift();
      continue;
    }
    if (WRAPPERS.has(basename(t[0]))) {
      const w = basename(t.shift());
      if (w === 'rtk' && t[0] === 'bypass') {
        t.shift();
      }
      while (t[0] && t[0].startsWith('-')) {
        t.shift();
      }
      continue;
    }
    break;
  }
  if (t.length) {
    t[0] = basename(t[0]);
  }
  return t;
}

// Global options before the subcommand: git -C <dir> / -c k=v / --no-pager…, gh -R <repo>. Returns { args, cwd }.
function globals(program, args, cwd) {
  const a = args.slice();
  let at = cwd;
  for (;;) {
    const x = a[0];
    if (program === 'git' && x === '-C' && a.length > 1) {
      at = resolve(at, a[1]);
      a.splice(0, 2);
      continue;
    }
    if (program === 'git' && x === '-c' && a.length > 1) {
      a.splice(0, 2);
      continue;
    }
    if (program === 'git' && /^(--no-pager|--paginate|-P|--no-replace-objects|--literal-pathspecs)$/.test(x || '')) {
      a.shift();
      continue;
    }
    if (program === 'git' && /^--(git-dir|work-tree|namespace)=/.test(x || '')) {
      a.shift();
      continue;
    }
    if (program === 'gh' && /^(-R|--repo)$/.test(x || '') && a.length > 1) {
      a.splice(0, 2);
      continue;
    }
    return { args: a, cwd: at };
  }
}

// ── Matching ─────────────────────────────────────────────────────────────────
const rx = (p) => new RegExp(p);
function matches(entry, program, args, ctx, cwd) {
  const m = entry.match;
  if (!m || m.program !== program) {
    return null;
  }
  const pos = args.filter((a) => !a.startsWith('-'));
  const words = m.words || [];
  for (let i = 0; i < words.length; i++) {
    if (!new RegExp(`^(?:${words[i]})$`).test(pos[i] ?? '')) {
      return null;
    }
  }
  if ((m.skipIfAny || []).some((p) => args.some((a) => rx(p).test(a)))) {
    return null;
  }
  let cap = null;
  if (m.argRegex) {
    cap = args.join(' ').match(rx(m.argRegex));
    if (!cap) {
      return null;
    }
  }
  if (m.main && !(ctx.isMain ? ctx.isMain(cwd) : false)) {
    return null;
  }
  return { cap, pos: pos.slice(words.length) };
}

const fill = (text, vars) => text.replace(/<(worktree|n|title)>/g, (all, k) => vars[k] ?? all);

export function redirect(command, ctx = {}, config = load()) {
  let cwd = ctx.cwd || process.cwd();
  const agent = ctx.agent || '';
  for (const raw of tokenize(command)) {
    const toks = peel(raw);
    if (!toks.length) {
      continue;
    }
    if (toks[0] === 'cd' || toks[0] === 'pushd') {
      if (toks[1]) {
        cwd = resolve(cwd, toks[1]);
      }
      continue;
    }
    const program = toks[0];
    const g = globals(program, toks.slice(1), cwd);
    for (const e of config.redirects) {
      const hit = matches(e, program, g.args, ctx, g.cwd);
      if (!hit) {
        continue;
      }
      const vars = {};
      const wt = ctx.worktree?.(g.cwd);
      if (wt) {
        vars.worktree = wt;
      }
      let n = null;
      if (e.n === 'pr') {
        n = hit.cap?.[1] ?? hit.pos.find((p) => /^\d+$/.test(p)) ?? ctx.prOfBranch?.(g.cwd) ?? null;
      }
      if (e.n === 'issue') {
        n = ctx.issueOfBranch?.(g.cwd) ?? null;
      }
      if (n) {
        vars.n = String(n).replace(/^#/, '');
      }
      const d = e.do?.[agent] !== undefined ? e.do[agent] : e.do?.default;
      const say = d && typeof d === 'object' ? d.say : null;
      const cmd = typeof d === 'string' ? fill(d, vars) : null;
      const why = e.why ? `${e.why}` : 'this action is blocked for agents';
      const reason = cmd
        ? `Blocked: ${why}. Use: ${cmd}. Do not ask the author.`
        : `Blocked: ${why}. ${say ? fill(say, vars) + ' ' : ''}Do not ask the author.`;
      return { id: e.id, command: cmd, reason };
    }
  }
  return null;
}

/**
 * Text of an entry by id, from the table only (without the denied command): <n>/<worktree> stay literal.
 * @param {string} id Entry id in redirects.json (or `_unmatched`).
 * @param {string} [agent] Role whose `do` applies; the default otherwise.
 * @param {object} [config] Parsed redirects.json.
 * @returns {string|null} The deny reason, or null when the id does not exist.
 */
export function reasonOf(id, agent = '', config = load()) {
  if (id === '_unmatched') {
    return 'Blocked: this action is denied for agents. Do not ask the author: tell Kevin with `fsd-ask flow "<what you need>"`.';
  }
  const e = config.redirects.find((x) => x.id === id);
  if (!e) {
    return null;
  }
  const d = e.do?.[agent] !== undefined ? e.do[agent] : e.do?.default;
  const why = e.why || 'this action is blocked for agents';
  const cmd = typeof d === 'string' ? d : null;
  const say = d && typeof d === 'object' ? d.say : null;
  return cmd
    ? `Blocked: ${why}. Use: ${cmd}. Do not ask the author.`
    : `Blocked: ${why}. ${say ? say + ' ' : ''}Do not ask the author.`;
}

// ── Table (block generated in common/redirects.md) ──────────────────────────────────
const cell = (d) => {
  const one = (v) =>
    typeof v === 'string' ? `\`${v.replace(/\|/g, '\\|')}\`` : v?.say ? v.say.replace(/\|/g, '\\|') : '—';
  const { default: def, ...by } = d || {};
  const rest = Object.entries(by).map(([a, v]) => `${a}: ${one(v)}`);
  return [one(def), ...rest].join('<br>');
};
/**
 * The Markdown table of the redirects, as it goes in common/redirects.md.
 * @param {object} [config] Parsed redirects.json.
 * @returns {string} Header, separator and one row per entry.
 */
export function table(config = load()) {
  const rows = config.redirects.map(
    (e) => `| ${e.label || e.id} | ${cell(e.do)} | ${(e.why || '').replace(/\|/g, '\\|')} |`,
  );
  return ['| Denied action | Team command | Why |', '| --- | --- | --- |', ...rows].join('\n');
}

const block = () => `${START}\n${table()}\n${END}`;
function readBlock(md) {
  const a = md.indexOf(START);
  const b = md.indexOf(END);
  return a < 0 || b < a ? null : [a, b + END.length];
}

// ── Fixtures: agent<TAB>cwd-kind<TAB>command<TAB>expected ───────────────────
/**
 * Runs the hook fixtures. cwd-kind: main (main folder) | worktree. expected: pass | blocked (denies without a command) |
 * the team command (worktree = /work/wt).
 * @param {string} [file] TSV fixtures file.
 * @param {object} [config] Parsed redirects.json.
 * @returns {{n: number, bad: string[]}} The number of fixtures and one message per failure.
 */
export function runFixtures(file = FIXTURES, config = load()) {
  const bad = [];
  let n = 0;
  for (const [i, line] of readFileSync(file, 'utf8').split('\n').entries()) {
    if (!line.trim() || line.startsWith('#')) {
      continue;
    }
    const [agent, kind, command, expected] = line.split('\t');
    n++;
    if (!expected) {
      bad.push(`line ${i + 1}: missing columns`);
      continue;
    }
    const r = redirect(
      command,
      { agent, cwd: '/work/wt', isMain: () => kind === 'main', worktree: () => '/work/wt' },
      config,
    );
    const got = !r ? 'pass' : (r.command ?? 'blocked');
    if (got !== expected) {
      bad.push(`line ${i + 1}: ${agent} [${kind}] ${command}\n    expected: ${expected}\n    got:      ${got}`);
    }
  }
  return { n, bad };
}

/**
 * The fsd-redirects command line: --table, --test [file], --write, --check.
 * @param {string[]} argv Arguments after the program name.
 * @returns {number} Exit code: 0 ok, 1 failed fixtures or a stale table, 2 wrong use or a missing file or marker.
 */
export function main(argv) {
  const [flag, arg] = argv;
  if (flag === '--table') {
    console.log(table());
    return 0;
  }
  if (flag === '--test') {
    const { n, bad } = runFixtures(arg || FIXTURES);
    if (bad.length) {
      console.log(`fsd-redirects: ${bad.length} of ${n} fixtures failed\n${bad.join('\n')}`);
      return 1;
    }
    console.log(`fsd-redirects: ${n} fixtures ok`);
    return 0;
  }
  if (flag === '--write' || flag === '--check') {
    if (!existsSync(TEAM_MD)) {
      console.log(`fsd-redirects: ${TEAM_MD} does not exist`);
      return 2;
    }
    const md = readFileSync(TEAM_MD, 'utf8');
    const at = readBlock(md);
    if (!at) {
      console.log(`fsd-redirects: markers ${START} … ${END} not found in common/redirects.md`);
      return 2;
    }
    const next = md.slice(0, at[0]) + block() + md.slice(at[1]);
    if (flag === '--check') {
      if (next !== md) {
        console.log('fsd-redirects: the common/redirects.md table is stale: fsd-redirects --write');
        return 1;
      }
      console.log('fsd-redirects: common/redirects.md table up to date');
      return 0;
    }
    if (next !== md) {
      writeFileSync(TEAM_MD, next);
    }
    console.log(
      next !== md
        ? 'fsd-redirects: common/redirects.md table updated'
        : 'fsd-redirects: common/redirects.md table was already up to date',
    );
    return 0;
  }
  console.log('usage: fsd-redirects --test [file] | --write | --check | --table');
  return 2;
}
