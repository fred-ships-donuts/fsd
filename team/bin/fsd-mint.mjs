// fsd-mint.mjs — mints the installation token of a team GitHub App (fsd-token and fsd-broker use it). No I/O on import.
//   requestBody(cfg, name, scope)   the POST body: { repositories: [repo], permissions } from the agents.json → tokens table (F1.6)
//   mint({ cfg, name, scope, keyFile, api, timeoutMs })   → { token, expires_at, body } · error with .code: 2 config · 3 network · 1 GitHub
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const fail = (code, message) => Object.assign(new Error(message), { code });
/**
 * The body of the token POST, from the agents.json → tokens table.
 *
 * @param {any} cfg agents.json.
 * @param {string} name The agent.
 * @param {string} scope 'repo' or 'org'.
 * @returns {string} The JSON body: { repositories: [repo], permissions }.
 * @throws {Error} With .code 2 when the permissions are missing, invalid or include workflows, or "repo" is missing.
 */
export function requestBody(cfg, name, scope) {
  const permissions = scope === 'org' ? cfg.tokens?.org : cfg.tokens?.repo?.[name];
  const repoName = String(process.env.FSD_REPO_SLUG || cfg.repo || '').split('/')[1];
  if (!permissions || !Object.keys(permissions).length || permissions.workflows) {
    throw fail(2, `${name} without valid ${scope} permissions in agents.json → tokens (never workflows)`);
  }
  if (!repoName) {
    throw fail(2, 'agents.json without "repo" (owner/name)');
  }
  return JSON.stringify({ repositories: [repoName], permissions });
}
/**
 * Mints the installation token of a team GitHub App.
 *
 * @param {{ cfg: any, name: string, scope?: string, keyFile: string, api?: string, timeoutMs?: number }} opts cfg:
 *   agents.json; name: the agent; scope: 'repo' or 'org'; keyFile: the App private key; api: the GitHub API URL;
 *   timeoutMs: the request timeout.
 * @returns {Promise<{ token: string, expires_at: string, body: string }>} The token, its expiry and the body sent.
 * @throws {Error} With .code: 2 config, 3 network, 1 GitHub.
 */
export async function mint({
  cfg,
  name,
  scope = 'repo',
  keyFile,
  api = process.env.FSD_GITHUB_API || 'https://api.github.com',
  timeoutMs = Number(process.env.FSD_TOKEN_TIMEOUT_MS) || 10000,
}) {
  const agent = cfg.agents[name];
  if (!agent) {
    throw fail(2, `unknown agent "${name ?? ''}" (use: ${Object.keys(cfg.agents).join(', ')})`);
  }
  const instId = scope === 'org' ? agent.org_installation_id : agent.installation_id;
  if (!instId) {
    throw fail(2, `${name} without ${scope === 'org' ? 'org_installation_id' : 'installation_id'} in agents.json`);
  }
  const reqBody = requestBody(cfg, name, scope);
  const b64 = (s) => Buffer.from(s).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const head = `${b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64(JSON.stringify({ iat: now - 60, exp: now + 540, iss: String(agent.app_id) }))}`;
  const jwt = `${head}.${createSign('RSA-SHA256').update(head).sign(readFileSync(keyFile)).toString('base64url')}`;
  let r, data;
  try {
    r = await fetch(`${String(api).replace(/\/+$/, '')}/app/installations/${instId}/access_tokens`, {
      method: 'POST',
      body: reqBody,
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        Authorization: `Bearer ${jwt}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'fsd-token',
      },
    });
    data = await r.json();
  } catch (e) {
    throw fail(3, `GitHub no response in ${timeoutMs / 1000}s (${e.name === 'TimeoutError' ? 'timeout' : e.message})`);
  }
  if (!r.ok) {
    throw fail(1, `GitHub ${r.status}: ${data?.message}`);
  }
  return { token: data.token, expires_at: data.expires_at, body: reqBody };
}
