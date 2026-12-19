// fsd-flow.mjs — the process flowchart in CONTRIBUTING.md §2, generated from fsd-stages.mjs (COLUMNS and TRANSITIONS).
// Mermaid between <!-- flow:start --> and <!-- flow:end -->. The detours (blocked, denied action, questions) and each stage's skills are text
// kept by hand below; the tests only check that the skills exist. Deterministic output. No side effects on import.
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { COLUMNS, TRANSITIONS } from './fsd-stages.mjs';

export const START = '<!-- flow:start -->';
export const END = '<!-- flow:end -->';
export const DOC = fileURLToPath(new URL('../../CONTRIBUTING.md', import.meta.url));

/**
 * Skills used at each stage, by COLUMNS key, kept by hand. Drawn next to each stage in the flowchart; the tests only check
 * that the skills exist.
 */
export const SKILLS = {
  backlog: ['writing-issues', 'running-pm-workflow'],
  arch: ['writing-handoffs'],
  dev: ['running-dev-workflow', 'self-reviewing-changes'],
  review: ['reviewing-prs', 'running-qa-workflow'],
  mergeReady: ['running-pm-workflow'],
};

const cap = (a) => a[0].toUpperCase() + a.slice(1);
const q = (s) => `"${String(s).replace(/"/g, "'")}"`;

/**
 * Renders the process flowchart as a Mermaid code block (fenced, language `mermaid`): one node per column with its roles,
 * one edge per pair of columns with the commands that move the card, the blocked detour, the skills and the questions.
 * Deterministic.
 * @param {Record<string, { base: string, who: string[] }>} [columns] The columns; defaults to `COLUMNS` of fsd-stages.mjs.
 * @param {Array<{ from: string, to: string, by: string }>} [transitions] The transitions; defaults to `TRANSITIONS`.
 * @returns {string} The fenced Mermaid block, without a trailing newline.
 */
export function render(columns = COLUMNS, transitions = TRANSITIONS) {
  const L = ['flowchart TD'];
  for (const [k, c] of Object.entries(columns)) {
    L.push(`  ${k}[${q(c.base + (c.who.length ? '<br/>' + c.who.map(cap).join(', ') : ''))}]`);
  }
  L.push(`  any([${q('any column')}])`);
  const edges = new Map();
  for (const t of transitions) {
    const key = `${t.from}>${t.to}`;
    edges.set(key, [...(edges.get(key) || []), t.by]);
  }
  for (const [key, by] of edges) {
    const [f, t] = key.split('>');
    L.push(`  ${f} -->|${q(by.join(', '))}| ${t}`);
  }
  L.push('  blocked{{"label blocked<br/>Kevin removes"}}');
  for (const k of Object.keys(columns).filter((x) => x !== 'done')) {
    L.push(`  ${k} -.-> blocked`);
  }
  for (const [k, list] of Object.entries(SKILLS)) {
    L.push(`  sk_${k}[${q('skill: ' + list.join(', '))}]`);
    L.push(`  sk_${k} -.- ${k}`);
  }
  L.push('  denied{{"action denied?"}} --> team["team command<br/>team/common/team.md"]');
  L.push('  tech{{"technical question?"}} --> mel["Mel decides"]');
  L.push('  prod{{"product question?"}} --> kevin["Kevin decides"]');
  return '```mermaid\n' + L.join('\n') + '\n```';
}

function span(md) {
  const a = md.indexOf(START);
  const b = md.indexOf(END);
  return a < 0 || b < a ? null : [a + START.length, b];
}

/**
 * The fsd-flow CLI: prints, checks or rewrites the flowchart between {@link START} and {@link END} in CONTRIBUTING.md.
 * Writes the result line to stdout.
 * @param {string[]} argv The arguments: `--print` (prints {@link render}), `--check` (compares) or `--write` (updates the file).
 * @param {string} [file] The Markdown file; defaults to {@link DOC}.
 * @returns {number} The exit code: 0 ok (printed, up to date or updated), 1 out of date on `--check`, 2 bad usage, missing
 *   file or missing markers.
 */
export function main(argv, file = DOC) {
  const [flag] = argv;
  if (flag === '--print') {
    console.log(render());
    return 0;
  }
  if (flag !== '--write' && flag !== '--check') {
    console.log('usage: fsd-flow --write | --check | --print');
    return 2;
  }
  if (!existsSync(file)) {
    console.log(`fsd-flow: ${file} does not exist`);
    return 2;
  }
  const md = readFileSync(file, 'utf8');
  const at = span(md);
  if (!at) {
    console.log(`fsd-flow: CONTRIBUTING.md is missing the markers ${START} / ${END}`);
    return 2;
  }
  const next = md.slice(0, at[0]) + '\n' + render() + '\n' + md.slice(at[1]);
  if (flag === '--check') {
    if (next !== md) {
      console.log('fsd-flow: CONTRIBUTING.md is out of date: run fsd-flow --write');
      return 1;
    }
    console.log('fsd-flow: CONTRIBUTING.md is up to date');
    return 0;
  }
  if (next !== md) {
    writeFileSync(file, next);
  }
  console.log(next !== md ? 'fsd-flow: CONTRIBUTING.md updated' : 'fsd-flow: CONTRIBUTING.md was already up to date');
  return 0;
}
