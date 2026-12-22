# The fsd team

GitHub identities (GitHub Apps), code and operation of the fred-ships-donuts agents.

**Philosophy: autonomous agents in an autonomous team.** The team works without the author: each role decides, does and delivers on its own, and what would get stuck waiting for someone is solved inside the team. The author only steps in on what is reserved to the author (the rules in `common/team.md`).

| agent | role | bot | model | effort | tools cut besides the common ones |
|---|---|---|---|---|---|
| kevin | PM | fsd-kevin[bot] | claude-opus-5-5 | medium | Agent |
| mel | Architect | fsd-mel[bot] | claude-sonnet-5-5 | medium | none |
| stuart | Node/TS Dev | fsd-stuart[bot] | claude-opus-5-5 | medium | none |
| bob | QA | fsd-bob[bot] | claude-sonnet-5-5 | medium | Agent, WebSearch, WebFetch |

Each role is a Linux user in the container, with its own `claude --bg` conversation. The supervisor `fsd-dispatch` (0 tokens) delivers each task and each message as a turn of that conversation, merges, cleans up and watches. The card flow is in [CONTRIBUTING.md §2](../CONTRIBUTING.md#2-project-board); the migration from tmux, in [docs/process/native-migration](../docs/process/native-migration/SPEC.md).

## Author commands

They run from your machine (through `docker exec` into the `fsd` container, or `FSD_CONTAINER`) or in the container as root. `bin/fsd-host.mjs` takes care of that; the arguments go as a list, never through a shell.

| Command | What it does |
|---|---|
| `fsd-watch [--loop [s]] [--fix]` | state, last signal, context, task and what is wrong in each role; the supervisor, the PAUSE and the notice queue. `--fix`: one supervisor round, if the loop is not running |
| `fsd-stats` | context of each conversation, calls and current task. `cost`: cost per role and card. `dashboard`: rework, deviations and time per column |
| `fsd-agent <role> claude` | opens the role's conversation in this terminal (← goes back, Ctrl+Z leaves; it stays alive) |
| `fsd-agent <role> claude "text"` | sends the text as the author; a stopped role is restarted |
| `fsd-agent <role> [command…]` | shell or command with the role's identity |
| `fsd-notify <role[,role…]> "text"` | author notice (`--quiet`: only on the next turn) |
| `fsd-stop <role…\|--all>` | asks for the shutdown with a handoff, waits for `HANDOFF-OK` and stops; `--force`, `--no-handoff`, `--relaunch` |
| `fsd-progress`, `fsd-cleanup --dry`, `fsd-usage.mjs status`, `fsd-session status`, `fsd-dispatch status` | what is stopped, what would be cleaned, the account usage, the sessions and the supervisor state |

Do not put the whole `bin/` on your PATH, because its `gh` would override yours: link only the commands above in `~/.local/bin`.

## What the supervisor does each round

- **Tasks:** fix first, then review, Ready for Development, architecture and triage, always by board position. Pulls the Backlog (`dispatch.readyMin` cards in each Ready queue); com `dispatch.readyMax` cards na Ready for Development (bloqueados contam), o Backlog não avança, de qualquer size.
- **PR:** who reviews depends on the author (Stuart or a human: Mel and Bob; Mel: Bob and Kevin; Bob: Mel and Kevin; Kevin: Mel and Bob). A PR without a card is work by its number. A conflict with develop and red CI go back to the PR author. With 2 approvals on the last commit, green CI and no conflict, it merges.
- **Messages:** a working role gets them at its next tool; an idle or stopped one, in a turn. Command notices are silent (they go on the next turn). What was left in the inbox of a role that stopped goes back to the queue.
- **Waits** (`fsd-await`, `fsd-wait`): leases with a deadline. With `--when`, wakes the waiting role when the condition happens or can no longer happen. A cycle on the same ref, quiet for `deadlock.cycleMin`, goes to the judge; everyone waiting for `deadlock.stallMin`, to Kevin.
- **Stuck turn:** no signal (hook, tool running, statusline) beyond `timing.turn`, the session is stopped and the task goes back; the same task stuck `maxUnstick` times is held until the card changes, and the author is notified.
- **Idle with an open task** (an API error ended the turn): gets the task again after `turn.idleMin`, up to `turn.maxNudges` times.
- **Full conversation:** above `dispatch.endOfDayAt`, asks for the wrap-up and opens another; overflowed, retires it without asking anything.
- **Repeated failure:** the 3rd in a row notifies Kevin, the 10th notifies the author, with a growing wait between attempts; the waiting role does not take the others' turn.
- **Team or card stopped**, old PAUSE, resolved `blocked` and new `decision` label: a notice to whoever resolves it.
- **Account usage:** comes from the sessions' statusline. From `usage.stopPct`, turns on `PAUSE` and `PAUSE.usage` and comments on the alert issue; lifts when the window resets. A `PAUSE` made by hand stays. A `StopFailure` for the limit pauses at once.
- **Cleanup:** every `cleanup.loopSeconds`, removes worktrees and branches merged `cleanup.mergedMin` ago, as each role, and the remote branch. Dirty, or with a commit outside develop, it stays.
- **Judge, end of day and awaiting-author issue** (`fsd-judge`, `fsd-eod`, `fsd-admit`).

It runs from a pinned copy (`fsd-dispatch pin`): a merged PR does not change the supervisor until the new copy is pinned. Journal in `dispatch/journal.jsonl`, log in `/var/log/fsd/dispatch.log`.

**Alert to the author (`fsd-alert`):** a Windows toast or `notify-send`, the line in `$FSD_STATE/ALERT` (always) and, with no desktop, a comment on the issue `agents.json → alert.issue`. Once per case.

## Tuning this installation

`agents.local.json` in the vault (`~/.config/fsd-agents/`), outside git, with the same paths as `agents.json` and over it, field by field. In the container, `fsd-users` copies it to `/etc/fsd/agents.local.json`, owned by root, on the next `docker restart fsd`: a role does not change its own limit. Invalid: `agents.json` applies, with a warning.

    { "agents": { "mel": { "claude": { "model": "claude-sonnet-5-5", "effort": "medium" } } },
      "claude_common": { "context": { "restartAbove": 100000 } }, "timing": { "turn": { "silentMin": 45 } } }

There is a single context ceiling: `min(limit − outputReserve, restartAbove)`. The 🟡/🔴 bands warn before it; above `restartAbove` the guard denies everything except the wrap-up (`WRAP_BASH` in `bin/fsd-context.mjs`): `fsd-handoff` (commit, push of the branch without a PR, handoff, new conversation), commit, read-only checks, `fsd-pr open`, delivery and `memory_handoff_begin`; a manual push stays denied. `fsd-restart` asks for a new conversation.

## File map

```
<repo>/team/
├── bin/                        the commands (each states its usage at the top) and the .mjs modules with tests next to them
├── contracts/                  the JSON of each delivery (schema and examples)
├── agents.json                 roles, models, context, times, supervisor, alert
├── claude-settings.json        hooks and deny for everyone
├── redirects.json              single source of "denied action → team command" (common/redirects.md is generated)
├── mcp.json                    the only MCP: ai-memory
├── common/team.md              the team rules, in everyone's prompt
├── agents/<role>/claude/       CLAUDE.md (the role), settings.json and settings.session.json, skills/ (all of the role's, no links)
├── setup/                      container, simulation, test fakes (stub-claude, fake-gh)
└── docs/, evals/               fixtures, container step by step, evaluation scenarios

In the container
/etc/fsd/profiles/<role>/       the role's profile, owned by root (settings, prompt, skills, git)
/var/lib/fsd-state/<role>/      the role's state: outbox, inbox, session-state, live, leases, entregas
/var/lib/fsd-state/PAUSE        the team PAUSE
/home/fsd-<role>/repo, wt/      the role's clone and worktrees (0700)
/home/fsd-dispatch/.config/fsd-agents/dispatch/   the supervisor: tasks, notices, failures, journal, pinned copies
/srv/fsd/team                   the team code in use, owned by root

In the vault (~/.config/fsd-agents, 600): keys/, ai-memory-tokens/, claude-oauth-token, agents.local.json
```

## Team times

All in `agents.json` → `timing`, read by `bin/fsd-timing.mjs`. A missing field is an error. A **ping** is how often something checks; a **deadline** is after how long something acts.

| field | kind | what it is |
|---|---|---|
| `waits.expireMin` | deadline (min) | validity of a wait without `--min` |
| `deadlock.cycleMin` · `stallMin` | deadline (min) | a quiet cycle of waits goes to the judge · everyone waiting, to Kevin |
| `judge.timeoutMin` | deadline (min) | a judge session that runs past it is killed and the case goes to the author |
| `readyGraceMin` | deadline (min) | `fsd-pr --ready` and `fsd-merge --ready` show the PR as stopped |
| `turn.silentMin` · `toolGraceMin` · `toolDefaultMin` | deadline (min) | stuck turn: no tool · Bash slack · another tool |
| `turn.maxUnstick` | count | the same task stuck this many times is held |
| `turn.idleMin` · `maxNudges` | deadline (min), count | an idle role with an open task gets it again |
| `turn.watchSeconds` | ping (s) | `fsd-watch --loop` |
| `cleanup.loopSeconds` · `mergedMin` | ping (s), deadline (min) | cleanup · minimum merge age |
| `progress.stallMin` · `cardMin` · `repeatMin` | deadline (min) | team stopped · card stopped · the same board is notified again |
| `progress.everyMin` · `pauseMin` · `inboxMin` | ping, deadline (min) | `fsd-progress` · old PAUSE · old notice in the inbox |
| `stop.pollSeconds` · `waitSeconds` | ping, deadline (s) | `fsd-stop` checks the answer · gives up |

New flow (`maquinas.md` §8; `turn.maxRetries`, §4.4): already required, each Donut of its rule uses them. A value that is not a number counts as missing.

| field | kind | value |
|---|---|---|
| `turn.maxRetries` | count | 3 |
| `query.answerMin` · `judgeMin` · `adversaryMin` · `adversaryRetryMin` | deadline (min) | 5 · 3 · 10 · 2 |
| `gate.timeoutMin` · `maxRounds` | deadline (min), count | 3 · 2 |
| `step.maxMin` · `normalMin` · `mergeHintMin` · `splitHintMin` | min | 30 · 12 · 5 · 20 |
| `stepReview.maxMin` · `fix.maxMin` | ceiling (min) | 10 · 10 |
| `call.fireMin` | deadline (min) of a `fire` | 30 |
| `tray.maxItems` · `recommendedItems` | count | 7 · 4 |

`FSD_READY_GRACE` and `FSD_STOP_WAIT` override them for a single command. The supervisor's ones (`loopSeconds`, `taskLeaseMin`, `admitEveryMin`, `triggersEveryMin`) live in `agents.json` → `dispatch`.

## Board columns

The name of each Status column carries the owner in parentheses (`Ready for Development (Stuart)`). `bin/fsd-stages.mjs` is the only place with the names: name and owner come from the same table row (the same one that says who is notified when a card reaches the queue). `stageName()` accepts the key (`devReady`), the name with or without the owner, in any case, and the old names; `fsd-board`, `fsd-queue`, `fsd-wait column` and the `fsd-lib` moves always compare through it, so the code works with the GitHub board under the old names or the new ones. `fsd-board rename [--dry]` puts the `fsd-stages.mjs` names on the GitHub options, in place (same ids, no card changes column; the state before goes to `$FSD_STATE/board-rename-<date>.json` and the result is checked). Run it once after merging a name change.

## Denied action → team command

`redirects.json` is the single source. Who reads it: the `fsd-redirect-hook` hook, `fsd-stop-guard` (`authorAsks`, `stopAsks`) and the generated table in `common/redirects.md`.

- **Hook** (`PreToolUse`, Bash): matches the command by token (splits `&&`, `||`, `;`, `|`, ignores `rtk`/`sudo`/`VAR=x`/`cd`/the program path, does not look inside quotes or a heredoc) and denies with `Blocked: <why>. Use: <command>. Do not ask the author.` It only denies: an error of any kind exits 0 silently. The profile's deny and `fsd-native-guard` (which opens `bash -c`, `eval`, `env` and variables) stay on guard.
- **Stop `fsd-stop-guard`:** a role that ends the turn asking the author for something is blocked once with "do not wait for the author"; the same request again within 30 min goes through, and Kevin is notified. Kevin is left out (`authorAsksSkip`). `fsd-wait --waiting-for author` is refused.
- `fsd-redirects --test` checks `docs/redirect-fixtures.tsv`; `--write` rewrites the table; `--check` exits 1 if it is stale.
- `fsd-flow --write` regenerates the CONTRIBUTING flow diagram from `fsd-stages.mjs`; `npm test` checks it.

## Deadlock judge

`fsd-judge <n>` (only as Kevin; the supervisor calls it) runs an isolated, read-only headless session (`claude -p --model sonnet --effort medium`, prompt in `judge-prompt.md`; argv in `bin/fsd-judge.mjs`: only `gh pr view|diff` and `gh issue view` in Bash, no `git` (`--output` writes a file), `--settings` denying the team state, credentials and secret files, and `--json-schema` with the answer contract) under the lock `$FSD_JUDGE_STATE/judge.lock` (default: `$FSD_STATE`; only the lock and `judged/` move, the credentials and the waits stay in `FSD_STATE`) and returns a verdict in JSON (Facts, Rule, Verdict). High confidence and no lock: comments `Decision (judge, …)` on the PR/issue and notifies the parties. Low confidence, an author decision, a reserved matter (#39, #40, `main`, `decision` label), a 2nd deadlock on the same PR (`judged/<n>.json`), an error, a timeout or invalid JSON: applies nothing and prints the comment `Deadlock: author decision needed`, which Kevin posts. `FSD_DRY=1` does not comment, notify or write; with `FSD_JUDGE_FIXTURE=<file>` it reads the answer from the file instead of calling `claude`.

## Container operation

The team runs in the container, with one Linux user per role (`fsd-kevin`, `fsd-mel`, `fsd-stuart`, `fsd-bob`), the supervisor `fsd-dispatch` (0 tokens) and the token broker `fsd-broker`. Each session is a `claude --bg` of the role, in the claude sandbox, in a cwd owned by root (`/srv/fsd/cwd/<role>`), with the role's clone in its home (`~/repo`) and the state in `/var/lib/fsd-state/<role>`.

1. **`team.env`** (template in `setup/team.env.example`): `FSD_NATIVE=1`. The team version does not live here: it is the `fsd-team` pin (step 8).
2. **Vault** (in the `fsd` home, on the `fsd-home-team` volume): one ai-memory token per role in `~/.config/fsd-agents/ai-memory-tokens/<role>`, the App keys in `~/.config/fsd-agents/keys/*.pem` and `~/.config/fsd-agents/claude-oauth-token` (the roles' Claude login).
3. **Create the container** with the sandbox's three `--security-opt` (without them, the session fails closed) and four named volumes (without them, a `docker rm` loses the logins, the clones and the state). All homes live in `fsd-home-team`; each role has its own clone in its home, which only it reads:

   ```
   docker run -d --name fsd --hostname fsd-<name> --restart unless-stopped --cap-add NET_ADMIN --device /dev/net/tun \
     --security-opt seccomp=unconfined --security-opt apparmor=unconfined --security-opt systempaths=unconfined \
     --env-file team.env -v fsd-home-team:/home -v fsd-projects:/media/fsd/Projects \
     -v fsd-srv:/srv/fsd -v fsd-state:/var/lib/fsd-state fsd
   ```

4. **First time:** `docker exec -it fsd entrar` and `fsd-setup` (fsd clone and vault). Then run `docker restart fsd`, because the entrypoint only prepares the native team when the container starts. Without a pin, this first boot pins the tip of GitHub's `develop`.
5. **Each role's login:** automatic. `fsd-users` writes each role's `~/.claude/.credentials.json` with the vault's `claude-oauth-token` (the one from `claude setup-token`); a new token in the vault reaches everyone on the next `docker restart fsd`. The trust of the session folder is also written automatically.
6. **Check:** `docker logs fsd` shows the commit in use (`fsd: native team at …`) or the reason for the failure, and `docker exec fsd fsd-team status` shows the pin and what is running. Then run `docker exec fsd supervisorctl status fsd-broker fsd-dispatch`. With `FSD_NATIVE=1` and the team not prepared, `fsd-dispatch` stays in FATAL. The round log is in `docker exec fsd tail -f /var/log/fsd/dispatch.log`.
7. **Pause:** `docker exec fsd touch /var/lib/fsd-state/PAUSE` (no new turn; whoever is working finishes). To resume, `docker exec fsd rm /var/lib/fsd-state/PAUSE`. A rate limit in a session also turns on this PAUSE, and it lifts when the usage window resets.
8. **Update the team:** `docker exec fsd fsd-team pin` and then `docker restart fsd`. The pin fetches GitHub's `develop` and pins its tip; if it is the commit already pinned, nothing changes. `fsd-team pin --host` pins the HEAD of your clone (`$FSD_REPO`), to run what has not reached `develop` yet (only what is committed). Only root changes the pin (validation R19): the team runs from a root-owned copy (`/srv/fsd/team.git`, with `transfer.fsckObjects`), and touching the host clone does not swap its code. The pin lives in `/srv/fsd/team-pin.json` (`sha`, `source`, `at`), on the `fsd-srv` volume; what is running, in `/srv/fsd/TEAM_SHA`. A Dockerfile change needs an image rebuild and recreating the container (`docker rm -f fsd` and the `docker run` above); the data stays in the volumes.

## Secrets

- **Another machine:** the same secrets go encrypted in `secrets.tar.age`. On the main machine: `bin/fsd-secrets pack` and commit; on the remote one: `bin/fsd-secrets unpack`. Container step by step in `team/docs/CONTAINER-STEP-BY-STEP.md`; values for your installation in `setup/team.env.example`.
- **After moving or renaming files:** `setup/check-paths` (or `npm run check:paths`) lists every broken link, anchor, script path and symlink, with `file:line`, and exits 1 if there is any. Read-only; `--root <folder>` checks another tree.
- **Before committing:** `setup/format` (or `npm run format`) formats all versioned JS/TS with prettier, including the node executables without an extension (picked by the shebang), with braces on every `if`, `for` and `while`; `--check` only checks, and it is what CI runs.
- **Code documentation:** `setup/check-docs` (or `npm run check:docs`) checks the JSDoc of what the branch touched (exported code with a touched line) and the JSDoc types on those lines; the rule is in [CONTRIBUTING](../CONTRIBUTING.md#code-documentation). With files on the command line, it checks only those.
- **Before touching paths, setup or scripts:** `setup/simulate-envs` clones the current branch into several layouts (containers with different names and paths, the main machine, a path with spaces) and shows where it breaks; it exits 0 only with no failures.
- **`keys/<slug>.pem`:** lost or leaked? Generate another on the App page and delete the old one.
- **`claude-oauth-token`:** rotate with `claude setup-token`. Save it without echoing to the screen: `read -rsp "token: " T && umask 077 && printf '%s\n' "$T" > claude-oauth-token && unset T`.
- **`ai-memory-tokens/<name>`:** rotate with `ai-memory api-key rotate <ID> --json`, writing the new `aim_…` to the file. To see the IDs, use `ai-memory api-key list`.
- **`cache/`:** disposable tokens.

## ai-memory

- Each agent is its own user on the server (`kevin`, `mel`, `stuart`, `bob`), with web login disabled.
- The handoff an agent creates comes back only to that agent.
- Pages and sessions of the ai-memory project `<workspace>/<project>` are shared with you.
- For a new agent:
  1. `ai-memory user add-human --username <name> --role user`;
  2. `ai-memory user disable --yes <name>`;
  3. `ai-memory api-key add --username <name> --label fsd-<name> --json`, with the `aim_…` written straight to `ai-memory-tokens/<name>`.

## GitHub rules

- Ruleset `ProtMain` (main): only the Admin (you, bypass always) updates/merges;
  a PR needs 1 approval; regular merge (no squash). Agents open and approve other agents' PRs.
- Interaction limits: collaborators_only, expires 2027-05-08 — renew.
