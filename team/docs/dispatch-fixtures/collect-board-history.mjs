#!/usr/bin/env node
// collect-board-history.mjs [output] — reads from GitHub (read only, the author's or an agent's gh) the board column changes
// (ProjectV2ItemStatusChangedEvent) of every issue and PR in the repository and writes board-history.json: one line per
// transition type (from → to, who moved it), with the count and the first and last example. The owner in parentheses is dropped
// from the name (the column name changed over time). The explained divergences of the previous file are kept.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = process.argv[2] || join(HERE, 'board-history.json');
const [owner, name] = JSON.parse(readFileSync(join(HERE, '..', '..', 'agents.json'), 'utf8')).repo.split('/');
const GH = process.env.FSD_REAL_GH || 'gh';
const EV =
  'timelineItems(first:100,itemTypes:[PROJECT_V2_ITEM_STATUS_CHANGED_EVENT]){nodes{... on ProjectV2ItemStatusChangedEvent{createdAt actor{login} previousStatus status}}}';
const page = (kind, after) =>
  JSON.parse(
    execFileSync(
      GH,
      [
        'api',
        'graphql',
        '-f',
        `query={repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){${kind}(first:100${after ? `,after:${JSON.stringify(after)}` : ''}){pageInfo{hasNextPage endCursor} nodes{number ${EV}}}}}`,
      ],
      { maxBuffer: 1 << 26, encoding: 'utf8' },
    ),
  ).data.repository[kind];
const events = [];
for (const kind of ['issues', 'pullRequests']) {
  let after = null;
  do {
    const p = page(kind, after);
    for (const n of p.nodes) {
      for (const e of n.timelineItems.nodes) {
        events.push({
          kind: kind === 'issues' ? 'issue' : 'pr',
          n: n.number,
          at: e.createdAt,
          by: e.actor?.login || '?',
          from: e.previousStatus || '',
          to: e.status || '',
        });
      }
    }
    after = p.pageInfo.hasNextPage ? p.pageInfo.endCursor : null;
  } while (after);
}
const base = (s) => String(s).replace(/ \(.*\)$/, '');
const rows = new Map();
for (const e of events.sort((a, b) => a.at.localeCompare(b.at))) {
  const key = `${e.kind}|${base(e.from)}|${base(e.to)}|${e.by}`;
  const r = rows.get(key) || {
    kind: e.kind,
    from: base(e.from),
    to: base(e.to),
    by: e.by,
    count: 0,
    first: null,
    last: null,
  };
  r.count++;
  r.first ||= `#${e.n} ${e.at}`;
  r.last = `#${e.n} ${e.at}`;
  rows.set(key, r);
}
let prev = {};
try {
  prev = JSON.parse(readFileSync(OUT, 'utf8'));
} catch {}
const out = {
  _comment: prev._comment || '',
  collectedAt: new Date().toISOString(),
  events: events.length,
  transitions: [...rows.values()].sort(
    (a, b) => b.count - a.count || `${a.from}${a.to}${a.by}`.localeCompare(`${b.from}${b.to}${b.by}`),
  ),
  divergences: prev.divergences || {},
};
writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
console.log(`${events.length} events, ${out.transitions.length} transition types → ${OUT}`);
