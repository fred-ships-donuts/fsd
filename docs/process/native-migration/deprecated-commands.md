# Commands deprecated in the migration to native

Commands from the tmux era that no longer make sense. Each entry has a name, a context (up to 3 lines) and a reason (up to 3 lines). Commands that only changed form are not listed here: they are in the [SPEC](SPEC.md). The test `deprecated.test.mjs` checks the format and that each piece is gone.

## `fsd-agent fred claude`

**Context:** opened an author session sharing the `sessions/` folder with the team's sessions.
It let the author and the agents exchange messages through SendMessage and ListAgents.
**Reason:** each role is a Unix user with its own home, and SendMessage is denied.
The author talks to a role through `fsd-agent <role> claude "text"` or `fsd-notify`.

## `fsd-agent <role> claude --model|--effort`

**Context:** started one session with a different model or effort.
**Reason:** the session options are fixed in the root's profile: the role and the caller do not change their own configuration (D6).
Model and effort are changed in `agents.json`, for every turn of the role.

## `fsd-wait` inside the `Monitor`

**Context:** the session sat in a process that polled GitHub until something new happened.
It woke the agent with one line; that was how the team waited for work.
**Reason:** the native session does not wait asleep, and the supervisor wakes whoever needs it, with no tokens.
`fsd-wait` stays: it shows what there is now or registers the wait and exits.

## `FSD_WAIT_SECONDS`

**Context:** changed the polling interval of `fsd-wait` in a session.
**Reason:** there is no more polling in a loop.

## `fsd-watch --fix --loop` as the watcher

**Context:** a loop that read the tmux panes, started, restarted and nudged sessions, and kept the cleanup running.
**Reason:** with no pane there is nothing to read; the supervisor watches, with the same triggers (`triggers.json`).
`fsd-watch` stays as the team's table, and `--fix` runs one supervisor round.

## `fsd-merge` for the roles

**Context:** the PR author merged with `fsd-merge <n>`, and Kevin merged the ready and stalled ones.
**Reason:** the author's decision D2: the supervisor merges, with green CI and the approvals.
The command stays for the supervisor and for the author.

## `fsd-issue ask`

**Context:** recorded a question to the author in an issue, with the `decision` label.
**Reason:** it already refused since the team stopped asking the author.
A decision that is the author's goes through `fsd-ask author`.

## `fsd-usage.mjs refresh` through the endpoint

**Context:** fetched the account usage from the API with the team's token, with a cache, a lock and retry-after.
**Reason:** the endpoint refuses the team's token (#214); usage comes from the sessions' statusline.
`refresh` stays: it applies the PAUSE for usage with the team's cache.

## `fsd-revive.mjs`

**Context:** any agent, on start or on each tool call, turned the dead watcher back on.
**Reason:** the supervisor is a container service, and supervisord restarts it.

## `fsd-loops.mjs kill`

**Context:** ended `fsd-watch` and `fsd-cleanup` loops left behind by tests.
**Reason:** no command starts a detached loop anymore; `fsd-cleanup` refuses a second process.

## `fsd-reload.mjs hash`

**Context:** wrote the hash of the configuration the session started with, so the watcher could restart one that went stale.
**Reason:** each turn already starts with the root's current profile, and the supervisor runs from a pinned copy.

## `fsd-redirects` for the tmux entries

**Context:** replaced a bare `tmux kill-server` and `tmux kill-session` with `fsd-qa clean`.
**Reason:** there is no team tmux server to protect; the `fsd-qa` test terminal has its own socket.

## `fsd-watch.timer` and `fsd-cleanup.timer`

**Context:** systemd timers and container services that kept the watcher and the cleanup running.
**Reason:** the supervisor does both jobs; in the container, the two services never ran.
