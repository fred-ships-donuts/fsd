# History cases for the dispatcher (F1.9)

> **History.** The tmux watcher was removed on 2026-11-25. The native destination of each trigger is in the `native` field of `triggers.json`, checked by `dispatch-fixtures.test.mjs`.

Test cases taken from what the team has already lived through: the watcher's actions, the board column changes and the notices.
They serve two moments:

- **Today:** `team/bin/dispatch-fixtures.test.mjs` (in `npm test`) replays the cases that already have a pure function
  (`cardColumn`, `ownersOf`, `uiDialog`, `resetTime`, `shouldAlert`, `contextAction`, `over`, `findStalls`, `findPause`,
  `findOldNotices`) and checks the catalog coverage.
- **F3.6:** `decide()` in `fsd-dispatch` replays all the cases. Each recorded trigger must produce the action equivalent to the
  watcher's, or the divergence is explained.

## Files

| File | What it has |
|---|---|
| `triggers.json` | The catalog: each known trigger (`id`, area, trigger, action, where it is in the code) |
| `watch.json` | The watcher (`classify()`/`act()` of `fsd-watch`): session, pane, context, PAUSE, cooldown |
| `loops.json` | The loops: account usage, cleanup, revive and the `fsd-progress` findings |
| `columns.json` | The column of a card with a PR (`cardColumn`) |
| `notices.json` | The notices: queue owner, request to the author, alert |
| `decide-replay.json` | F3.6: each trigger replayed in `decide()` (22, run in the test) or with the divergence explained (17: replaced, end of day, lease or stays in the loop) |
| `board-history.json` | The real board transitions (299 events, 49 types), with the divergences explained |
| `collect-board-history.mjs` | Regenerates `board-history.json` from GitHub, read only, without losing the divergences |

## Shape of a case

```json
{ "id": "c-changes", "trigger": "C.changes", "evidence": [{ "source": "github board #193", "at": "…", "line": "…" }],
  "input": { … }, "expect": { … }, "replay": "cardColumn" }
```

- **`evidence`:** where the case came from (`watch.log` line, issue, board transition). It is empty when the trigger exists in
  the code and never showed up in the recorded history. `watch.log` lines are quoted as they were recorded.
- **`replay`:** `null` when no pure function replays the case today. The watcher's pane cases read tmux, so only `decide()`
  will replay them.

## What the test requires

- Every trigger in the catalog has at least one case.
- Every state of `classify()` and every action of `act()` in `fsd-watch` is in the catalog. A new state in the watcher with no
  case fails `npm test`.
- Every real board transition is in `TRANSITIONS` (`fsd-stages.mjs`) or has a divergence with a category:
  - `legado`: the old flow or columns;
  - `manual`: a decision by Kevin, Mel or the author;
  - `cardColumn`: an automatic rule;
  - `fsd-issue`: direct entry into a queue;
  - `anomalia`: wrong behavior on record.

## Sources

The host's `watch.log` only has the beginning (2026-11-09): the rest of the watcher history was not kept. The 2026-11-16 cases
come from the incident issues:
- #188: PR without checks;
- #193: usage and context;
- #197: revive;
- #212: test watchers;
- #214: usage endpoint.

The columns come from GitHub itself (`ProjectV2ItemStatusChangedEvent`).
