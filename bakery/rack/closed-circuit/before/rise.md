# Rise (TECH REVIEW): closed-circuit

- Stage: Rise
- Owner: Architect
- Source: flavor.md#acceptance — thirteen items: a skill records itself, a stage closes only with that record, and an older donut is redone with its records kept

## Feasible

Yes. The one part nobody had tried, a skill that records itself when it opens, was run in Claude Code (`probe.md`, P1 to P6). The rest is text files the CLI already writes.

## Risks

- The injected command does not run: a setting turns it off, or the auto mode leaves it to the agent. The line right below it in each skill says to run `fsd called <skill>` before going on. Tested by A1 and A13.
- `fsd` is missing or older than the skills, and the command fails. A failed command stops the whole skill from opening, so the line ends in `|| echo`, which P4 proved.
- A skill with `allowed-tools` asks the user the first time in the default mode, and is denied when nobody is there to answer (P3). The user sees the prompt; nothing is recorded that did not happen.
- The gate of the takeout writes the record of the Taste in the same `donut.yaml` the move compares. The move is planned again after the gate.
- The Fry counts tasks against the items of the Prep; it cannot tell which task is for which item. One task for two items is refused, as `fsd-fry` already asks for one task per item.
- The agent moves to another folder with its own `bakery/`, such as a second checkout. The calls are kept per project, so the close is refused there, with the skill to call. Calling it again records it.
- Every test and every eval world that closes a stage has to open its skill first. One helper in the tests, one in `src/evals/world.sh`, and the case worlds that approve by themselves.
- Windows without Git Bash: `||` needs PowerShell 7. `fsd check` already runs on Unix only for its commands.
- Security: the session id becomes a folder name, so only letters, figures, `-` and `_` are taken, up to 128; the skill comes from a closed list of seven. The record goes under `.fsd/cache/` of the project and nowhere else. `fsd donut redo` refuses a donut folder that is a link, as every command does, and copies links as links. The folder in `--from` is only read, for one `SKILL.md`. No secret, no download, no new dependency.

## Must never

| # | Mechanism |
| --- | --- |
| N1 | one function, `closingCall`, returns the call of this session or the refusal; the four approvals, the task status and the takeout gate ask it before they write anything (`core/stages.ts`) |
| N2 | a call lasts the whole session and covers every donut and task; a stage already recorded is never asked for again by a check (`core/calls.ts`, `core/stages.ts`) |
| N3 | every refusal of the circuit is made in one file from the stage, which carries the name of its skill (`core/stages.ts`) |
| N4 | the record in the donut is copied from the call, never from an argument, and is written only by the command that closes, together with the approval, in one transaction (`core/stages.ts`, `engine/donutWrite.ts`) |
| N5 | the six skills are looked up as Claude Code finds them, `.claude/skills/<name>/SKILL.md` in the project and in the home, links followed, and beside the skill that was opened (`core/reachable.ts`) |
| N6 | an approval with no record is refused, never replaced; `fsd donut redo` makes its own copy, with no filter and links as they are, outside the donut, compares it byte for byte, moves it in and only then changes a file, inside one transaction that undoes everything on a failure (`engine/donutRedo.ts`) |

## Landing

| Decision | Why it is one-way | How it lands |
| --- | --- | --- |
| `stages` in `donut.yaml` and `closedWith` in a task: `skill`, `version`, `session`, `at`, and `sha` for the Taste | donuts in progress carry it between versions | new keys, which an older `fsd` keeps and ignores |
| The command `fsd called <skill> --from <folder>` and its exit 0 in every case | installed skills call it, and may be older or newer than the CLI | a public command, documented; the name does not change (project) |
| `fsd approve` without `--user`, and with `rise` | scripts and skills that pass `--user` stop working | breaking change in the changelog; lines written before are still read |
| The folders `before/`, `before-2/` inside a donut | it is the only copy of the old records | written by `fsd donut redo`, never changed by any command |
| Closing a stage needs a Claude Code session | every later stage counts on it | the refusal says to open Claude Code (project) |

## Discarded alternatives

- Hooks in the settings of the user that watch the Skill tool: a stronger proof, but the installer would write in a file of the user, and a typed skill needs a second hook.
- Reading the session logs of Claude Code: a private format, in a folder outside the project.
- One call of the skill per task: refuses two tasks done well with one call, a case seen in the runs of `skill-evals real`.
- Reopening every later stage when the Flavor is approved again: a changed comma would redo three stages. The sha of each file already tells what changed.
- The record in a file of its own: one more file to lose; `donut.yaml` is already written only by the CLI.

## Cold read

| Finding | Evidence | Resolution |
| --- | --- | --- |
| the gate of the takeout writes `donut.yaml` after the move took its snapshot, so the move fails | src/cli/commands/donut.ts:443, src/cli/engine/donutRun.ts:35 | fixed - Risks: the move is planned again after the gate; Flavor A3 |
| the copy of the engine drops `README.md` and `evals` and rewrites links | src/cli/engine/ops.ts:24 | fixed - N6: a copy of its own, outside the donut first; Flavor A7 |
| "below the home" leaves out a project outside the home | flavor.md#inputs | fixed - Flavor Inputs: only the home itself is never a project |
| an approval cut in the middle leaves an approval with no record | src/cli/commands/approve.ts:174 | fixed - N4: approval and record in one transaction; Flavor A5 |
| `taste.md` can change after the Taste closed | flavor.md#behavior | fixed - the record of the Taste has the sha of `taste.md`; Flavor A2 |
| nothing maps tasks to items of the Prep | src/cli/core/donutFiles.ts:371 | fixed - Risks and Flavor: a count, at least one task per item |
| sub-agents and the allowed skill were not proved | probe.md | fixed - P5 and P6 ran and recorded |
| which copy of the skill gives the version | flavor.md#inputs | fixed - `--from` gives the folder that was opened |
| what the redo does with the rest of the donut | flavor.md#behavior | fixed - Flavor: the accepted state is kept, records taken out, `before-2` |
| whether `smaller` closes the Craving | flavor.md#behavior | fixed - Flavor: it does not |
| a task started again, and `fsd-bakery-donuts` as a second way through the Fry | src/cli/commands/donut.ts:361 | fixed - Flavor: the record leaves the task; A11 sends the building to `fsd-fry` |

## Open questions

None.
