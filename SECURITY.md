# Security

## Reporting a vulnerability

Do not put the details in a public issue. Open an issue titled `security: contact`, with no details, and the maintainer answers with a private channel. Say which version you ran (`fsd -v`) and what an attacker gains.

## What fsd writes

`fsd` runs on your machine with your permissions. It writes only inside its scopes:

- the global scope: `~/.fsd/` (skills, `installed.json`, `config.json`, cache and logs) and `~/bakery/`;
- the project scope: `<cwd>/.fsd/`, `<cwd>/bakery/` and the two lines `.fsd/cache/` and `.fsd/logs/` in `<cwd>/.gitignore`;
- the links `.claude/skills/<name>` (in `~` or in the project) that point to the installed skills.

The current directory decides the project: `fsd` never looks in parent directories.

## How a run protects your files

- **Verify before writing.** Each run first checks, without writing, that every destination is inside the scope (`realpath`, so a link cannot lead outside), that it can write there, and that nothing changed since the plan. Then it writes.
- **The destination comes from the skill's name and the scope**, never from the `path` recorded in `installed.json`, so a tampered registry cannot point an update or a removal elsewhere.
- **Nothing of yours is deleted in place.** A folder in the way is moved aside, and the run journal can put it back. A failure or `ctrl+c` before the commit undoes the run, and a run that died is undone by the next one.
- **One run at a time per project**, through the lock `.fsd/cache/lock`.
- **An unreadable `installed.json`** (not JSON, or written by a newer fsd) stops the run instead of being replaced, so no entry is lost.
- **A skill you edited is not overwritten.** `installed.json` keeps the `contentHash` of each copy, and an upgrade of a copy that no longer matches is refused unless you pass `--force`.

## What fsd does not protect

- **Skills are instructions for your AI agent.** Installing one gives it the same trust as any prompt you run. Read a skill before you install it.
- **`fsd update` reaches the network.** It asks `registry.npmjs.org` for the latest version and runs `npm install -g`, so it trusts npm and your npm configuration.
- **`fsd check taste` runs the commands** written in the Prep's `## Proofs`. Run it only on a project you trust.
