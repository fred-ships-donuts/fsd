// fsd-cleanup.mjs — o que o fsd-cleanup decide e o que cada papel limpa na própria home (SPEC 1.10 da migração nativa).
//   plan({ merged, open, remote, now, mergedMin })   { list: [{ branch, sha, n, ageMin, remote }], skipped: [{ branch, why }] }   pura
//        merged: PRs mesclados [{ number, headRefName, headRefOid, mergedAt }] · open: nomes de branch com PR aberto · remote: Map(nome → sha)
//   cleanRole({ repo, home, list })                  na home de um papel: [{ branch, done: [passos] } | { branch, why }]; sem nada dele, nada
// Nada é forçado: worktree sujo, commit fora da develop ou branch que andou depois do merge ficam, com o motivo.
// CLI (o verbo cleanup do fsd-session-exec, como o papel): node fsd-cleanup.mjs role <arquivo.json>   imprime o JSON de cleanRole
import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { join, sep, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { markSet } from './fsd-mark.mjs';

export const PROTECTED = new Set(['main', 'develop', 'HEAD']);
export const SAFE = /^(?![-/])(?!.*(?:\.\.|\/\/|@\{|\.lock(?:\/|$)))[A-Za-z0-9._/-]+(?<![/.])$/;
const SHA = /^[0-9a-f]{40}$/;
export const valid = (x) =>
  !!x &&
  typeof x === 'object' &&
  typeof x.branch === 'string' &&
  SAFE.test(x.branch) &&
  !PROTECTED.has(x.branch) &&
  SHA.test(x.sha || '');

export function plan({ merged = [], open = [], remote = new Map(), now, mergedMin }) {
  const list = [],
    skipped = [],
    busy = new Set(open),
    seen = new Set();
  // O merge mais novo de cada nome vale: um branch reaproveitado tem vários PRs.
  for (const p of [...merged].sort((a, b) => Date.parse(b.mergedAt) - Date.parse(a.mergedAt))) {
    const branch = p.headRefName;
    if (!branch || seen.has(branch) || PROTECTED.has(branch)) {
      continue;
    }
    seen.add(branch);
    const skip = (why) => skipped.push({ branch, why });
    const at = Date.parse(p.mergedAt);
    if (!valid({ branch, sha: p.headRefOid })) {
      skip('nome ou commit fora do padrão');
      continue;
    }
    if (busy.has(branch)) {
      skip('PR aberto');
      continue;
    }
    if (!Number.isFinite(at)) {
      skip('sem a hora do merge');
      continue;
    }
    const ageMin = Math.floor((now - at) / 60000);
    if (ageMin < Number(mergedMin)) {
      skip(`mesclado há ${ageMin} min (mínimo ${mergedMin})`);
      continue;
    }
    const there = remote.get(branch);
    if (there && there !== p.headRefOid) {
      skip('o branch tem commit depois do merge');
      continue;
    }
    list.push({ branch, sha: p.headRefOid, n: p.number, ageMin, remote: !!there });
  }
  return { list, skipped };
}

const real = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return resolve(p);
  }
};
export function cleanRole({ repo, home, list }) {
  const git = (cwd, ...a) => {
    const r = spawnSync('git', ['-C', cwd, ...a], { encoding: 'utf8', timeout: 120000 });
    return {
      ok: r.status === 0,
      out: (r.stdout || '').trim(),
      err: (r.stderr || r.error?.code || '').trim().split('\n')[0].slice(0, 160),
    };
  };
  const heads = git(repo, 'for-each-ref', '--format=%(refname:short) %(objectname)', 'refs/heads');
  if (!heads.ok) {
    throw new Error(`não li os branches de ${repo}: ${heads.err}`);
  }
  const local = new Map(
    heads.out
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        const i = l.lastIndexOf(' ');
        return [l.slice(0, i), l.slice(i + 1)];
      }),
  );
  const trees = new Map(
    git(repo, 'worktree', 'list', '--porcelain')
      .out.split('\n\n')
      .map((b) => [/^branch refs\/heads\/(.+)$/m.exec(b)?.[1], /^worktree (.+)$/m.exec(b)?.[1]])
      .filter(([b, p]) => b && p),
  );
  const out = [],
    mine = (Array.isArray(list) ? list : []).filter((x) => valid(x) && local.has(x.branch));
  if (!mine.length) {
    return out;
  }
  if (!git(repo, 'fetch', '-q', '--no-write-fetch-head', 'origin', 'develop:refs/remotes/origin/develop').ok) {
    return mine.map((x) => ({ branch: x.branch, why: 'fetch da develop falhou' }));
  }
  for (const { branch } of mine) {
    const tip = local.get(branch),
      path = trees.get(branch),
      skip = (why) => out.push({ branch, why });
    if (!git(repo, 'merge-base', '--is-ancestor', tip, 'refs/remotes/origin/develop').ok) {
      skip('commit fora da develop');
      continue;
    }
    const done = [];
    if (path && existsSync(path)) {
      if (!(real(path) + sep).startsWith(real(join(home, 'wt')) + sep)) {
        skip(`worktree fora de ~/wt (${path})`);
        continue;
      }
      const st = git(path, 'status', '--porcelain');
      if (!st.ok) {
        skip(`não li o worktree: ${st.err}`);
        continue;
      }
      if (st.out) {
        skip('worktree com arquivos modificados ou novos');
        continue;
      }
      const rm = git(repo, 'worktree', 'remove', path);
      if (!rm.ok) {
        skip(`worktree remove: ${rm.err}`);
        continue;
      }
      done.push('worktree');
    }
    git(repo, 'worktree', 'prune');
    // Com o commit esperado: se o branch andou no meio, o git recusa.
    const del = git(repo, 'update-ref', '-d', `refs/heads/${branch}`, tip);
    if (!del.ok) {
      skip(`branch: ${del.err}`);
      continue;
    }
    try {
      markSet(branch, { issue: null, agent: null }, { repo });
    } catch {}
    out.push({ branch, done: [...done, 'branch local'] });
  }
  return out;
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, file] = process.argv.slice(2);
  if (cmd !== 'role' || !file) {
    console.error('uso: node fsd-cleanup.mjs role <arquivo.json>');
    process.exit(2);
  }
  try {
    console.log(
      JSON.stringify(
        cleanRole({ repo: process.env.FSD_REPO, home: process.env.HOME, list: JSON.parse(readFileSync(file, 'utf8')) }),
      ),
    );
  } catch (e) {
    console.error(`fsd-cleanup: ${String(e.message).split('\n')[0]}`);
    process.exit(1);
  }
}
