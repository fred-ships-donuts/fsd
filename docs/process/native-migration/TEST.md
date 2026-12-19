# TEST: full migration of the team to native

## 1. Layers
| Layer | What it proves | Where |
|---|---|---|
| Unit | pure rule, every edge | `team/bin/<nome>.test.mjs` |
| Command | the real executable, per process, with fake GitHub, board and claude | `team/bin/<nome>-cli.test.mjs` |
| Integration | real supervisor and simulated agents that act, fail, hang and die | `team/bin/native-team-*.test.mjs` |
| Container | users, permissions and services | `simulate-container` |

## 2. Coverage (R13)
A floor of 95% in statements, lines, branches and functions, the four equal, checked in CI. The measure is global: `team/` and `src/` count together, as a single number. An executable file or module that no test loads counts as 0%.

The UI art and layout stay outside the measure, because the project rule is not to test them ([ARCHITECTURE](../../ARCHITECTURE.md#tests), `writing-unit-tests`): `src/cli/ui/art/`, `src/cli/ui/hero/`, `src/cli/ui/components/`, `src/cli/ui/screens/`, `src/cli/ui/App.tsx`, `src/cli/ui/layout.ts` and `src/cli/ui/theme.ts`. The exclusion is the list of paths in `test:coverage` (`--test-coverage-exclude`), never a comment in the code. The rest of `src/cli/ui/` (`run.ts`, `labels.ts`, `terminal/`) is still counted. Author's decision of 2026-11-30.

A comment that tells coverage to ignore a block (`node:coverage ignore`, `c8 ignore`, `istanbul ignore`) is forbidden, and CI fails if one appears. Code that no entry point reaches is deleted, and the rest is tested. Author's decisions of 2026-11-29: the 95% floor equal for the four metrics, statements included, `src/` inside the rule, the global measure and the ban.

With V8 coverage (node and c8), statements and lines come out almost equal: both come from the same executed blocks. Only Istanbul instrumentation (nyc) counts each statement separately.

Starting point, with `src/` included: 86.1% · 75.5% · 82.1%, 759 tests.

Global measurement of 2026-11-29, at `22a4798`, by c8 with `--all` over the 908 tests (statements · lines · branches · functions): **65.0% · 65.0% · 89.3% · 90.6%**. Branches and functions are optimistic: c8 does not count those of a file that no test loads. It also does not credit the runs made in copies of `team/` (the supervisor's pinned copy, the clones): `team/setup/coverage` gives 98.4% of lines for `team/`, and c8 close to 96%. To reach the 95% floor, about 4,000 covered lines are missing, almost all in `src/`.

Per folder, at the same commit (lines · branches · functions):

- `team/`, by `team/setup/coverage`: 98.4% · 91.1% · 97.9%, already above the floor in total. Of the 101 files, 50 are below 90% in one of the three metrics, almost always in branches.
- `src/`, by c8 with `--all`: 28.3% of lines. Of the 69 files, 45 are not loaded by any test: the whole UI, the wizard, the commands and `core/`. c8 does not count branches or functions of a file that is not loaded, so the 74.0% of branches and 66.0% of functions it shows are optimistic. This is where the work of T7.3 lies.

## 3. Scenarios of the simulated agents (R14)
| # | Scenario | Expected |
|---|---|---|
| S1 | S card from Backlog to merge, with nobody | Done, one PR, two approvals |
| S2 | L card with a handoff from Mel | Done |
| S3 | Bob requests changes, Stuart fixes | goes back to In Review and reaches Done |
| S4 | agent hangs in the middle of the turn | session stopped, task goes back, Kevin notified |
| S5 | agent always hangs on the same task | alert to the author, task held, the others go on |
| S6 | session dies (daemon goes down, line is left over) | next turn opens |
| S7 | `claude` always fails for one role | the others work; notices at the 3rd and the 10th |
| S8 | GitHub goes down and comes back | round fails and says so; nothing is duplicated |
| S9 | board returns garbage | round fails, no action |
| S10 | conflict after the approvals | goes back to the PR author and reaches Done |
| S11 | PR by Mel | Bob and Kevin review; merge |
| S12 | PR without a card | reviewed and merged |
| S13 | `blocked` unblocked and a new `decision` | Kevin wakes up once |
| S14 | usage limit in the middle | PAUSE, comes back, work goes on; a manual PAUSE stays |
| S15 | supervisor dies between writing and calling | does not duplicate a turn |
| S16 | agent ends without a delivery | asked 3 times, Kevin notified, lease returned |
| S17 | message to a role that is working, idle, shut down and stopped | reaches each one by the right path |
| S18 | wait for a PR fulfilled and impossible | whoever was waiting wakes up with the reason |
| S19 | impasse in a cycle | judge once |
| S20 | `fsd-stop --all` in the middle of the work | closes with a handoff; nothing only on disk |
| S21 | full context | end of day and a new conversation (out of the tests until #332) |
| S22 | cleanup with unsent work | nothing is lost |
| S23 | corrupted JSON in each state file | the round goes on or says why |
| S24 | two supervisors | only one works |

## 4. Implementation errors (R15)
Each error found while implementing, with the test that holds it.

| # | Error | Test |
|---|---|---|
| E1 | A turn that always fails counted as busy and stopped the whole queue (the 3 h of #308) | `fsd-dispatch-cli`: "a turn that always fails… the others work meanwhile" |
| E2 | `tasks.json` deleted in the middle of the round came back when the next turn was written | `fsd-dispatch-loop`: "a task taken away in the middle of a round" |
| E3 | A message put in the box at the end of a turn woke nobody | `fsd-dispatch-cli`: "a message left in the box" |
| E4 | `null` (valid JSON) in a state file brought down every round, forever | `fsd-dispatch-cli`: "corrupt state files of the watch" |
| E5 | The first time the role is seen hid a turn that was already stopped | `fsd-vigil`: "a primeira vista não esconde" |
| E6 | A merge refused by the gate was taken as done, every minute, silently | `fsd-dispatch-cli`: "a merge the gate refuses" |
| E7 | A usage reading with no reset time held the team forever | `fsd-dispatch-cli`: "usage: over the limit" |
| E8 | PAUSE for usage turned on and nothing turned it off; `resets_at` in seconds was read as a date | `fsd-dispatch-cli`: "usage: over the limit" |
| E9 | GitHub's `UNKNOWN` in the middle of the recomputation flipped the task key and would duplicate the correction | `fsd-triggers`: "stickyConflicts"; `fsd-dispatch-cli`: "while GitHub computes" |
| E10 | The correction of a PR by Mel counted as Stuart's card and held his new card | `fsd-dispatch-cli`: "a correction of Mel does not hold" |
| E11 | A failure in the middle of the triggers would swallow the decision request | `fsd-dispatch-cli`: "blocked solved and decision asked" |
| E12 | Kevin's `fsd-wait any` showed the reserved ones (#39): `backlog` is both a case and a column name, and the column won | `fsd-wait`: "any: what matters to each role" |
| E13 | Commands run by the supervisor as Kevin would write to Kevin's outbox with another owner, and the notice would be refused | `fsd-notify`: "from the author and from the supervisor" |
| E14 | Command notices would each start opening a paid turn | `fsd-dispatch-cli`: "a quiet message opens no turn" |
| E15 | Red CI after the review notified nobody | `fsd-dispatch-cli`: "red CI wakes the author" |
| E16 | A documents branch of Kevin's with a card would move the card and give the task to Stuart | `native-roles`: "Kevin and Mel open only a documents branch" |
| E17 | A test read the machine's real transcript (`~/.claude`) | `fsd-usage`: "fsd-restart reads $FSD_STATE/PAUSE" |
| E18 | Overflowed conversation: the role stayed stuck in it forever (the tmux catalog had "estourou → reinicia") | `fsd-dispatch-cli`: "overflow"; `fsd-messenger`: "StopFailure" |
| E19 | A turn that ends in an API error left the task stopped for 2 h (tmux nudged it in 5 min) | `fsd-dispatch-cli`: "nudge" |
| E20 | A new review requested on the same commit (`fsd-pr reply`) did not become a task | `fsd-dispatch-cli`: "a review asked again" |
| E21 | Nudging a role with an unreadable hook state would cut a live turn | `fsd-dispatch-loop`: "nudgeTasks" |
| E22 | The supervisor and `fsd-stop` wrote the whole `sessions.json`, and one erased the other | `fsd-stop`: "two processes writing" |
| E23 | A role's transcript goes over 1 MB and `spawnSync` cut it | `maxBuffer` in `fsd-session.mjs`, covered by `fsd-stats` |
| E24 | An `.mjs` module is not executable: the machine's `fsd-usage.mjs status` would fail in the container | `fsd-host`: "relay: every command" |
| E25 | A role would change its own context limit by writing `agents.local.json` in its state folder | `fsd-local`: "in the container the local file is the root's" |
| E26 | A path with a space became `%20` in `fsd-session.mjs` and brought down `fsd-watch`, `fsd-stats` and `fsd-session` | `spaces.test.mjs` |
| E27 | Right after the push the API still returns the old commit: the card stayed in Changes Requested and the correction was requested again | `native-team`: S3, S10; `fsd-dispatch-cli`: "a correction that was sent" |
| E28 | `fsd-merge` ignored `FSD_GH` and would call the real GitHub in a test | `native-team`: S1 |
| E29 | `cat <<< x` was read as a heredoc and hid the commands of the following lines from the hook | `fsd-hooks`: "tokenize" |
| E30 | A failing install of the `fsd-map` engine left the lock for 10 min, and the other agents gave up | `fsd-tools`: "another version is reinstalled" |
| E31 | `check-paths x` accepted the wrong argument; `fsd-judge` ignored `FSD_GH` | `fsd-tools`: "check-paths", "fsd-judge" |
| E32 | A PR comment without a `body` brought down `fsd-qa prep` with `FSD_QA_REDO` | `fsd-qa`: "session: prep, run, wait" |
| E33 | `fsd-release` ignored `FSD_GH` and would call the real GitHub in a test | `fsd-release-cli`: "plan and prepare", "rollback" |
| E34 | `fsd-release audit verify` did not report tampering with the last entry or a cut at the end of the file: no following line held its hash | `fsd-release-publish`: "the head of the chain is anchored"; `fsd-release-cli`: "publish" |
| E35 | `check-docs` demanded documentation for files that only arrived through a merge of `develop` (work from another task) | `fsd-tools`: "check-docs" |
| E36 | `team/setup/format` was committed outside its own format: the check only sees files in git, and it was not there yet | `fsd-tools`: "format" |
| E37 | The required CI jobs were written by hand in 9 places (fake-agent and tests); `format` and `docs` in `REQUIRED_CI` left the fake CI pending. Now they all come from `REQUIRED_CI` | `native-team`: S1–S16b; `fsd-column`, `fsd-wait`, `fsd-dispatch-cli` |
| E38 | `skill-triggers` counted as "none" the call that ended in an error `result` (quota exhausted): a whole round of 90 cases came back zeroed without reporting an error | `skill-triggers`: "a failed call exits 1" |
| E39 | `skill-triggers` simulated the middle of the task without saying that the start had already run: the model started over with `fsd-arch start` or `fsd-review start`, and the right step counted as "acted without a skill" | `skill-triggers`: "the prompt is the real task card" |
| E40 | With the required reading in the workflow skills, `skill-triggers` counted as "acted without a skill" the `fsd-issue show` that the rule itself asks for; a read-only first action is now left out of the count | `skill-triggers`: "a read-only first action is a read" |
| E38 | K18 looked for the judge's answer in Kevin's box, but since T1.1 the supervisor writes a notice that wakes in `dispatch/notices/`: `simulate-container` failed with the right supervisor | `k-checks`: K18 "R28: a resposta do juiz chega ao Kevin" |
| E39 | `skill-triggers` simulated the middle of the task without saying that the start had already run: the model started over with `fsd-arch start` or `fsd-review start`, and the right step counted as "acted without a skill" | `skill-triggers`: "the prompt is the real task card" |
| E40 | With the required reading in the workflow skills, `skill-triggers` counted as "acted without a skill" the `fsd-issue show` that the rule itself asks for; a read-only first action is now left out of the count | `skill-triggers`: "a read-only first action is a read" |
| E39 | A `gh` that exits without reading its input made the `spawnSync` of `fsd-alert` get `EPIPE`, and the `EPIPE` hid the reason `gh` wrote: the test failed sometimes, only with the whole suite | `fsd-commands`: "fsd-alert: toast, notify-send, file and the issue" |
| E40 | With the required reading in the workflow skills, `skill-triggers` counted as "acted without a skill" the `fsd-issue show` that the rule itself asks for; a read-only first action is now left out of the count | `skill-triggers`: "a read-only first action is a read" |
