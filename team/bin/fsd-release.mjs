// fsd-release.mjs — the release in the RELEASE.md standard (E5, D7). Pure: no git, network or clock (the fsd-release CLI gathers the data).
//   PRODUCT(path)                         what goes into the published product (the same scope as the changelog job): src/ and package.json
//   bumpOf(commit) · nextVersion({ lastTag, base, commits })   SemVer from the Conventional Commits that touch the product
//   promoteUnreleased(changelog, version, date, repo)          Keep a Changelog: [Unreleased] → [x.y.z] - date, links at the end
//   setPackageVersion(pkgText, version) · releaseBody({ version, notes, checklist, author })
export const PRODUCT = (p) => /^src\//.test(p) || /^package(-lock)?\.json$/.test(p);
const RANK = { none: 0, patch: 1, minor: 2, major: 3 };
export function bumpOf({ subject = '', body = '', files = [] }) {
  if (!files.some(PRODUCT)) {
    return 'none';
  }
  const m = /^([a-z]+)(\([^)]*\))?(!)?:/.exec(subject);
  if (!m) {
    return 'none';
  }
  if (m[3] || /^BREAKING[ -]CHANGE:/m.test(body)) {
    return 'major';
  }
  if (m[1] === 'feat') {
    return 'minor';
  }
  if (m[1] === 'fix' || m[1] === 'perf') {
    return 'patch';
  }
  return 'none';
}
const parse = (v) => {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v || ''));
  if (!m) {
    throw new Error(`invalid version: ${v}`);
  }
  return m.slice(1).map(Number);
};
/**
 * The next version. No tag yet: the first release is the package.json version (base). With a tag: the biggest bump of the
 * product commits since it.
 * @param {object} o Inputs.
 * @param {string|null} o.lastTag Last v* tag, or null.
 * @param {string} o.base Version in package.json.
 * @param {{subject?: string, body?: string, files?: string[]}[]} [o.commits] Commits since the tag.
 * @returns {{version: string|null, bump: string, counted: number}} The version (null when nothing ships), the bump and how many commits count.
 * @throws {Error} When the tag is not a valid version.
 */
export function nextVersion({ lastTag, base, commits = [] }) {
  if (!lastTag) {
    return {
      version: String(base).replace(/^v/, ''),
      bump: 'first',
      counted: commits.filter((c) => bumpOf(c) !== 'none').length,
    };
  }
  const bump = commits.map(bumpOf).reduce((a, b) => (RANK[b] > RANK[a] ? b : a), 'none');
  const [M, m, p] = parse(lastTag);
  const version =
    bump === 'major'
      ? `${M + 1}.0.0`
      : bump === 'minor'
        ? `${M}.${m + 1}.0`
        : bump === 'patch'
          ? `${M}.${m}.${p + 1}`
          : null;
  return { version, bump, counted: commits.filter((c) => bumpOf(c) !== 'none').length };
}
/**
 * Keep a Changelog: turns [Unreleased] into [version] - date and updates the links at the end.
 * @param {string} changelog CHANGELOG.md text.
 * @param {string} version New version (x.y.z).
 * @param {string} date Release date (YYYY-MM-DD).
 * @param {string} repo owner/name for the compare links.
 * @returns {{text: string, notes: string}} The new CHANGELOG and the notes of the release.
 * @throws {Error} When there is no [Unreleased] section or it is empty.
 */
export function promoteUnreleased(changelog, version, date, repo) {
  const t = String(changelog);
  const i = t.indexOf('## [Unreleased]');
  if (i < 0) {
    throw new Error('CHANGELOG without "## [Unreleased]"');
  }
  const after = t.indexOf('\n## [', i + 1);
  const linksAt = t.search(/\n\[Unreleased\]: /);
  const end = after > 0 ? after : linksAt > 0 ? linksAt : t.length;
  const body = t.slice(i + '## [Unreleased]'.length, end).trim();
  if (!body) {
    throw new Error('[Unreleased] empty: nothing to release');
  }
  const prev = /\n## \[(\d+\.\d+\.\d+)\]/.exec(t.slice(end))?.[1];
  let out = `${t.slice(0, i)}## [Unreleased]\n\n## [${version}] - ${date}\n\n${body}\n${t.slice(end)}`;
  const link = `[${version}]: https://github.com/${repo}/${prev ? `compare/v${prev}...v${version}` : `releases/tag/v${version}`}`;
  out = out.replace(
    /\[Unreleased\]: \S+/,
    `[Unreleased]: https://github.com/${repo}/compare/v${version}...HEAD\n${link}`,
  );
  return { text: out.replace(/\n{3,}/g, '\n\n'), notes: body };
}
/**
 * The [x.y.z] section of a CHANGELOG (for the GitHub Release notes).
 * @param {string} changelog CHANGELOG.md text.
 * @param {string} version The version (x.y.z).
 * @returns {string} The section body, trimmed.
 * @throws {Error} When the CHANGELOG has no section for the version.
 */
export function sectionOf(changelog, version) {
  const t = String(changelog);
  const i = t.indexOf(`## [${version}]`);
  if (i < 0) {
    throw new Error(`CHANGELOG without [${version}]`);
  }
  const body = t.slice(t.indexOf('\n', i) + 1);
  const j = body.search(/\n## \[|\n\[Unreleased\]: /);
  return (j >= 0 ? body.slice(0, j) : body).trim();
}
export function setPackageVersion(pkgText, version) {
  const j = JSON.parse(pkgText);
  if (j.version === version) {
    return pkgText;
  }
  return pkgText.replace(/("version"\s*:\s*")[^"]+(")/, `$1${version}$2`);
}
/**
 * The items the author checks before approving the release PR; they go into the PR body as checkboxes
 * (releaseBody) and mirror the RELEASE.md checklist.
 *
 * @type {string[]}
 */
export const CHECKLIST = [
  'CI green on the release branch (build, test, paths, format, docs, shellcheck)',
  'CHANGELOG section matches what ships (Keep a Changelog)',
  'package.json version = the tag',
  'Release notes reviewed',
  'After merge: signed tag, GitHub Release with SBOM and SHA-256 checksums (no npm publish)',
  'Audit entry recorded; rollback plan in RELEASE.md',
];
export function releaseBody({ version, notes, author, base = 'develop' }) {
  return [
    `Release v${version}: \`${base}\` → \`main\`. Prepared by fsd-release, run by the author; @${author} is the only approver (RELEASE.md).`,
    '',
    '## Notes',
    '',
    notes.trim(),
    '',
    '## Checklist',
    '',
    ...CHECKLIST.map((c) => `- [ ] ${c}`),
    '',
  ].join('\n');
}

// ── F5.3: merge and signed tag, GitHub Release assets, audit. These functions do I/O (git, npm, files).
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, basename } from 'node:path';
/**
 * The release PR only goes in with: base main, head release/v*, the author's approval on the head (their last review) and green CI.
 * @param {any} pr PR as gh returns it.
 * @param {object} o Options.
 * @param {string} o.author The author's GitHub login.
 * @param {(pr: object) => string} o.ciState CI state of the PR ('green' when it passes).
 * @returns {string[]} The reasons that block the release (empty when it can go).
 */
export function releaseGate(pr, { author, ciState }) {
  const fail = [];
  if (pr.state !== 'OPEN') {
    fail.push(`PR ${pr.state}`);
  }
  if (pr.baseRefName !== 'main') {
    fail.push(`base ${pr.baseRefName} (must be main)`);
  }
  if (!/^release\/v\d+\.\d+\.\d+$/.test(pr.headRefName || '')) {
    fail.push(`head ${pr.headRefName} (must be release/vX.Y.Z)`);
  }
  const mine = (pr.reviews || []).filter(
    (r) => String(r.author?.login || '').toLowerCase() === String(author).toLowerCase() && r.state !== 'COMMENTED',
  );
  const last = mine.at(-1);
  if (!last || last.state !== 'APPROVED' || (last.commit?.oid && last.commit.oid !== pr.headRefOid)) {
    fail.push(`no approval from the author (${author}) on the head`);
  }
  const ci = ciState(pr);
  if (ci !== 'green') {
    fail.push(`CI ${ci}`);
  }
  if (pr.mergeable === 'CONFLICTING') {
    fail.push('conflict with main');
  }
  return fail;
}
const git = (repo, args, env = {}) =>
  spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
/**
 * Tag signed with an SSH key (D7, T5.3.1); allowedSigners verifies it.
 * @param {object} o Inputs.
 * @param {string} o.repo Repository path.
 * @param {string} o.tag Tag name.
 * @param {string} o.sha Commit to tag.
 * @param {string} o.key The private key (in the container, the broker's).
 * @param {string} o.message Tag message.
 * @returns {void}
 * @throws {Error} When git tag -s fails.
 */
export function signTag({ repo, tag, sha, key, message }) {
  const r = git(repo, ['-c', 'gpg.format=ssh', '-c', `user.signingkey=${key}`, 'tag', '-s', tag, '-m', message, sha]);
  if (r.status !== 0) {
    throw new Error(`git tag -s: ${(r.stderr || '').trim().split('\n')[0]}`);
  }
}
export function verifyTag({ repo, tag, allowedSigners }) {
  const r = git(repo, ['-c', 'gpg.format=ssh', '-c', `gpg.ssh.allowedSignersFile=${allowedSigners}`, 'tag', '-v', tag]);
  return { ok: r.status === 0, out: `${r.stdout}${r.stderr}`.trim() };
}
export const sha256File = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
export const checksums = (files) => files.map((f) => `${sha256File(f)}  ${basename(f)}`).join('\n') + '\n';
/**
 * Checks a CycloneDX SBOM from npm sbom against the package.
 * @param {object} sbom Parsed SBOM.
 * @param {{name: string, version: string}} pkg Package name and version.
 * @returns {string[]} The problems found (empty when valid).
 */
export function validSbom(sbom, { name, version }) {
  const why = [];
  if (sbom?.bomFormat !== 'CycloneDX') {
    why.push('bomFormat is not CycloneDX');
  }
  if (!/^1\.\d+$/.test(String(sbom?.specVersion || ''))) {
    why.push('invalid specVersion');
  }
  // npm sbom puts the folder name in component.name; the package is in bom-ref and in purl (pkg:npm/<name>@<version>).
  const c = sbom?.metadata?.component;
  const purl = `pkg:npm/${String(name).replace(/^@/, '%40')}@${version}`;
  if (c?.version !== version || (c?.['bom-ref'] !== `${name}@${version}` && c?.purl !== purl)) {
    why.push(`metadata.component ≠ ${name}@${version}`);
  }
  return why;
}
/**
 * Assets: the npm pack tarball (no publish), the CycloneDX SBOM and the SHA256SUMS of both.
 * @param {object} o Inputs.
 * @param {string} o.repo Clean checkout of the tag.
 * @param {string} o.out Output folder.
 * @returns {{tgz: string, sbom: string, sums: string}} Paths of the three assets.
 * @throws {Error} When npm pack or npm sbom fails, or the SBOM is invalid.
 */
export function buildAssets({ repo, out }) {
  mkdirSync(out, { recursive: true });
  const pkg = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8'));
  const pack = spawnSync('npm', ['pack', '--silent', '--pack-destination', out], { cwd: repo, encoding: 'utf8' });
  if (pack.status !== 0) {
    throw new Error(`npm pack: ${(pack.stderr || '').trim().split('\n')[0]}`);
  }
  const tgz = join(out, pack.stdout.trim().split('\n').at(-1));
  const sb = spawnSync('npm', ['sbom', '--sbom-format', 'cyclonedx', '--sbom-type', 'application'], {
    cwd: repo,
    encoding: 'utf8',
    maxBuffer: 64 << 20,
  });
  if (sb.status !== 0) {
    throw new Error(`npm sbom: ${(sb.stderr || '').trim().split('\n')[0]}`);
  }
  const sbom = join(out, `${pkg.name}-${pkg.version}.cdx.json`);
  writeFileSync(sbom, sb.stdout);
  const why = validSbom(JSON.parse(sb.stdout), pkg);
  if (why.length) {
    throw new Error(`SBOM: ${why.join('; ')}`);
  }
  const sums = join(out, 'SHA256SUMS');
  writeFileSync(sums, checksums([tgz, sbom]));
  return { tgz, sbom, sums };
}
// Audit (T5.3.3): one line per event, each with the hash of the previous one; editing a line breaks the chain.
// The last line has no successor to keep its hash: the head (how many entries and the hash of the last one) lives in
// <file>.head, so editing the last entry, or cutting the end of the file, is caught too.
const lineHash = (l) => createHash('sha256').update(l).digest('hex');
const auditLines = (file) => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean) : []);
/**
 * Appends an entry to the audit chain and updates its head.
 * @param {string} file The audit .jsonl file.
 * @param {object} entry The event to record.
 * @returns {string} The line written.
 */
export function auditAppend(file, entry) {
  const lines = auditLines(file);
  const prev = lines.length ? lineHash(lines.at(-1)) : 'genesis';
  const line = JSON.stringify({ ...entry, prev });
  appendFileSync(file, line + '\n', { mode: 0o600 });
  writeFileSync(`${file}.head.tmp`, JSON.stringify({ entries: lines.length + 1, hash: lineHash(line) }) + '\n', {
    mode: 0o600,
  });
  renameSync(`${file}.head.tmp`, `${file}.head`);
  return line;
}
/**
 * Verifies the audit chain and its head.
 * @param {string} file The audit .jsonl file.
 * @returns {{ok: true, entries: number} | {ok: false, at: number, why?: string}} The entry count, or the first bad entry (0-based) and why.
 */
export function auditVerify(file) {
  const lines = auditLines(file);
  let prev = 'genesis';
  for (let i = 0; i < lines.length; i++) {
    let j;
    try {
      j = JSON.parse(lines[i]);
    } catch {
      return { ok: false, at: i };
    }
    if (j.prev !== prev) {
      return { ok: false, at: i };
    }
    prev = lineHash(lines[i]);
  }
  let head = null;
  try {
    head = JSON.parse(readFileSync(`${file}.head`, 'utf8'));
  } catch {
    /* no head */
  }
  if (!(Number.isInteger(head?.entries) && head.entries >= 0 && typeof head.hash === 'string')) {
    head = null;
  }
  if (!head) {
    return lines.length
      ? { ok: false, at: lines.length - 1, why: 'no head of the chain, or it is unreadable' }
      : { ok: true, entries: 0 };
  }
  if (head.entries !== lines.length) {
    return {
      ok: false,
      at: Math.min(head.entries, lines.length),
      why: `the head records ${head.entries} entry(ies) and the file has ${lines.length}`,
    };
  }
  if (lines.length && head.hash !== prev) {
    return { ok: false, at: lines.length - 1, why: 'the last entry does not match the head' };
  }
  return { ok: true, entries: lines.length };
}
