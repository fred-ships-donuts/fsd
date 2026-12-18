# SPEC: full migration of the team to native

Covers requirements R1 to R15 of the [PRD](PRD.md). The supervisor is `fsd-dispatch`; everything in it spends no tokens.

## 1. New pieces

### 1.1 Notices (`fsd-notices.mjs`) — R4
- One file per notice in `$FSD_STATE/dispatch/notices/<id>.json`: `{ from, to, text, urgent, ref?, key? }`. `from` is `supervisor` or `autor`.
- `add()` with the same `key` as a notice not yet delivered does not duplicate it; it replaces the text.
- `list()` returns the outbox message format (with `file`), so `decide()`, `deliver` and `consume` work unchanged: the notice restarts the role, enters the turn or goes to the inbox of whoever is working.
- Unreadable file, unknown recipient or empty text: refused, with a line in the log, and removed from the queue.
- Every `tellKevin` now uses `add()`.

### 1.2 Turn watcher (`fsd-vigil.mjs`) — R2
Pure. Input: sessions, hook state, tools in progress, clock and `timing.turn`.

| Situation | Alive while |
|---|---|
| Bash in progress | `now < início + timeout do comando + toolGraceMin` |
| another tool in progress | signal up to `toolDefaultMin` ago |
| no tool | signal up to `silentMin` ago |

- Signal = the newest among the hook time, the tool records and the statusline file (`cost.json`).
- The tools come from `<estado do papel>/live/<id>.json`, written by `fsd-context-guard` (previously in `/tmp`, which the supervisor does not read).
- Stuck → `unstick` action: stops the session, clears `live/`, returns the task, notifies Kevin. The same task stuck `maxUnstick` times → alert to the author and the task is held until the card changes.
- Hook time unreadable or missing: counts from the first round in which it was seen; never marks stuck for lack of data.
- Applies under PAUSE (stopping what died is not new work).

### 1.3 Repeated failure (`fsd-failures.mjs`) — R2, R5
- Action signature = type + target + task/PR. On the 3rd failure in a row: notice to Kevin. On the 10th: alert to the author, once. A success resets it.
- Wait between attempts: none after the 1st failure (the next round retries), then 1, 2, 4, 8, 16 and 30 min. A role in the wait does not count as busy and gets no turn (`decide({ cooling })`); the others go on.
- A whole round that fails (board or GitHub down): 10 in a row → alert to the author; the next good one resets it.

### 1.4 Stalled card — R2
- **Stalled team:** there is an open card with no block, nobody is working, no task action came out, and this lasts `progress.stallMin` → one notice to Kevin with the oldest card. Does not apply under PAUSE or without quota.
- **Stalled card:** work column with no movement for `progress.cardMin` → one notice per movement.
- **Old PAUSE and old inbox:** current `fsd-progress` rules.

### 1.5 Account usage — R3
- On each round the supervisor applies `fsd-usage` with the team's cache. `resets_at` accepts seconds (statusline), milliseconds and ISO.
- **It does not clear on its own** (author's decision, 2026-12-10): neither the reset time, nor a new reading below the limit, nor time resumes the team. Only the author resumes, with `fsd-resume`; with usage still above the limit, it refuses without `--force`, and with `--force` it releases that window until the window rolls over. The reactive pause (`StopFailure` `rate_limit`) follows the same rule.
- Turning the pause on alerts the author once per window; the author's resume clears the alert.

### 1.6 Supervisor triggers — R6
| Trigger | What happens |
|---|---|
| `blocked` with all `Blocked by` closed | notice to Kevin, once per set |
| new `decision` label (except #39 and #40) | notice to Kevin, once per issue |
| PR in conflict with the card in In Review or Ready to Merge | card → Changes Requested; task for the PR author |
| PR open without a card | reviewers work from the PR; with the gate open, the supervisor merges |
| PR from Mel, Bob or Kevin | the other two review, never the author; the fix goes back to the PR author |

Reviewers: Stuart and human author → Mel and Bob; Mel → Bob and Kevin; Bob → Mel and Kevin; Kevin → Mel and Bob. Without a card there is no numbered acceptance: the task is `revisao` for everyone. A human PR with requested changes does not become anyone's task.

### 1.7 Conditional waits — R7
The lease gets `cond: { pr, on, head? }`. The supervisor checks on each round: condition met → releases the lease and notifies whoever was waiting; PR closed without the condition → releases it and gives the reason.

### 1.8 Role stop (`stopped.json`) — R9
`decide()` ignores a stopped role: no turn, no task; messages are kept. A card whose role is stopped does not count as a stalled team.

### 1.9 From the author's machine (`fsd-host.mjs`) — R9
An author command outside the container (without `/var/lib/fsd-state`) re-runs itself through `docker exec` in the `FSD_CONTAINER` container (default `fsd`), as the user the table says. Arguments go as a list, never through a shell. Container stopped: one line and exit 4.

### 1.10 Cleanup per role — R10
New verb `cleanup <branch>` in `fsd-session-exec`: as the role, removes the worktree and the local branch of that name only if it is clean and has no commit outside `develop`. The remote branch is removed with the supervisor's token.

## 2. Inventory and destination of each command — R1

States: **F** works as it did · **M** changed form, same purpose · **D** deprecated.

| Command | Destination | In native |
|---|---|---|
| `fsd-watch` | M | team table from the supervisor; `--fix` runs one round; `--loop [s]` repeats the table; the watcher is the supervisor itself |
| `fsd-wait any`, `todo`, `mine`, `ready`, `column`, `backlog`, `decision`, `blocked`, `deadlock` | M | shows what is there now and exits; the supervisor is the one that wakes |
| `fsd-wait pr <n> <cond>` | M | already met: says so and exits 0; otherwise records the conditional wait (1.7) and exits 0 |
| `fsd-wait … --waiting-for` | M | records the lease with or without a condition |
| `fsd-notify` | M | outbox (role), notices (author); `sent: a,b`; `--quiet` goes in the next turn |
| `fsd-inbox drain, count, valid, append` | M | `append` to a peer goes through the outbox; the rest is the same |
| `fsd-restart [--dry-run]` | M | below `restartAbove`: goes on; above: asks the supervisor for a new conversation, which retires it with nothing only on disk |
| `fsd-handoff [--state] [--commit] [--push] [--comment -] [--note] [--restart]` | M | closes the conversation above `restartAbove`: each part on its own with its parameter; without a parameter, runs the ones that fit and says which were skipped and why |
| `fsd-stop <papéis>`, `--all`, `--sem-handoff`, `--force` | M | asks for the close, waits, stops and marks stopped; `--religar` undoes it |
| `fsd-agent <papel>`, `<papel> <comando>` | M | shell or command as the role's user, in the container |
| `fsd-agent <papel> claude ["texto"]` | M | opens the conversation (`claude attach`); with text, sends it as the author; a stopped role is restarted |
| `fsd-agent fred`, `--model`, `--effort` | D | see `deprecated-commands.md` |
| `fsd-alert` | F | the supervisor calls it; in the container, file and #147 |
| `fsd-progress` | M | rules run in the supervisor; the command shows the current state |
| `fsd-cleanup --once, --loop, --dry` | M | the supervisor calls it; per role (1.10) |
| `fsd-stats` | M | state, context, task and cost read from the supervisor |
| `fsd-stats consumo, painel` | F | also from the author's machine |
| `fsd-queue` | M | native texts; the same otherwise |
| `fsd-dev start, sync` | M | Kevin and Mel: only `start - <slug> --docs` or `--chore`, without a card |
| `fsd-review start, diff, read, post` | M | Kevin: only reviewer PRs; Bob: only PRs without an issue |
| `fsd-issue show, new, decide, triage` | M | `new` allowed for Mel |
| `fsd-pr` and subcommands | M | native texts and notices |
| `fsd-arq`, `fsd-board` | M | notices arrive |
| `fsd-qa` and subcommands | M | `fsd-qa wait` for a slow command (#310) |
| `fsd-merge <n>`, `--ready` | M | supervisor and author; still denied for a role (D2), see `deprecated-commands.md` |
| `fsd-judge` | F | |
| `fsd-usage refresh, status, resume, statusline, stop-failure` | M | `refresh` applies the team's cache; `resume` is `fsd-resume` |
| `fsd-resume [--force]` | M | author only: deletes the PAUSE (from usage or by hand); with usage still above the limit, refuses without `--force`. The usage pause does not clear on its own (author's decision, 2026-12-10) |
| `fsd-context-guard`, `fsd-stop-guard`, `fsd-redirect-hook`, `fsd-redirects` | M | native texts and notices |
| `fsd-flow` | M | native diagram |
| `fsd-token`, `fsd-token-file`, `gh`, `git-credential-fsd`, `fsd-denied-hook`, `fsd-map`, `fsd-mcp-filter`, `fsd-trash`, `fsd-verify-hook` | F | |
| `fsd-aceitar`, `fsd-secrets`, `fsd-sync-pair`, `fsd-memory-backup` | F | from the machine |
| `fsd-release` | F | untouched (postponed) |
| `fsd-session`, `fsd-session-hook`, `fsd-dispatch`, `fsd-diga`, `fsd-duvida`, `fsd-espera`, `fsd-entrega`, `fsd-ticket`, `fsd-admit`, `fsd-broker`, `fsd-native-guard`, `fsd-audit`, `fsd-eval` | F | already native |
| modules `fsd-pane`, `fsd-dialogs`, `fsd-revive`, `fsd-reload`, `fsd-fresh` | D | no separate pane or watcher |
| container services `fsd-watch` and `fsd-cleanup` and systemd timers | D | the supervisor does it |

## 3. Security, unchanged
- A role does not write to another role's folder, does not see another role's token and does not write to `develop` or `main`.
- An author notice only comes in through whoever already controls the container (`docker exec` as `fsd-dispatch`).
- `fsd-stop --force` and the cleanup never discard unpushed changes without saying so.
