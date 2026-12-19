// fsd-alert.mjs — the alert to the author (#143, S5 of #124). No side effects on import; the fsd-alert CLI uses it, and the supervisor calls the CLI.
//   sanitize(s, max)                  strips control characters and line breaks, joins spaces, cuts at max
//   deliver({ agent, state, text, channels, log })
//        channels = { desktop: [{ name, send }], file, github }; each send(msg) returns true/false and never throws.
//        Desktop in order, the first that delivers wins; the ALERT file always; GitHub only if no desktop delivered.
//        Returns the list of channels that delivered.
export const sanitize = (s, max = 200) =>
  String(s ?? '')
    .replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();

/**
 * Delivers an alert to the author through the given channels. Desktop channels are tried in order and the first that
 * delivers wins; the ALERT file is always written; GitHub is used only if no desktop channel delivered. A channel that
 * throws counts as not delivered and is logged.
 * @param {{ agent?: string, state?: string, text?: string, channels?: { desktop?: Array<{ name: string, send: (msg: object) => boolean }>, file?: (msg: object) => boolean, github?: (msg: object) => boolean }, log?: (line: string) => void }} alert
 *   `agent`, `state` and `text` are sanitized (40, 40 and 200 characters); `log` receives one line per failed channel.
 * @returns {string[]} Names of the channels that delivered.
 */
export function deliver({ agent, state, text, channels = {}, log = () => {} }) {
  const msg = { agent: sanitize(agent, 40), state: sanitize(state, 40), text: sanitize(text, 200) };
  const run = (name, send) => {
    try {
      return send(msg) === true;
    } catch {
      log(`${name}: failed`);
      return false;
    }
  };
  const out = [];
  let desktop = false;
  for (const c of channels.desktop || []) {
    if (run(c.name, c.send)) {
      out.push(c.name);
      desktop = true;
      break;
    }
  }
  if (channels.file && run('file', channels.file)) {
    out.push('file');
  }
  if (!desktop && channels.github && run('github', channels.github)) {
    out.push('github');
  }
  return out;
}
