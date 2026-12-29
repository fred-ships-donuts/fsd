# Flavor (SPEC): closed-circuit

- Stage: Flavor
- Owner: PM + Architect
- Source: craving.md#expected-result — the six stages form one closed circuit, and the skills are the only way through it

**Approved**: 2026-12-26 - user: "aceito a execucao de tudo de forma autonoma" - sha: 66be2bd37fd7

## Behavior

**The record.** Each of the six stage skills, and `fsd-expediter`, runs `fsd called <skill> --from <its folder>` when it is opened, by the agent or by the user. The command records the skill for the Claude Code session it runs in. The record lasts as long as the session: a new session, or one after `/clear`, has none.

**Closing a stage.** The command that closes a stage asks for the record of its skill in the same session, then writes in the donut which skill closed the stage, its version, the session and the moment.

| Stage | Closed by | Skill |
| --- | --- | --- |
| Craving | `fsd approve craving` | `fsd-craving` |
| Flavor | `fsd approve flavor` | `fsd-flavor` |
| Rise | `fsd approve rise` (new) | `fsd-rise` |
| Prep | `fsd approve prep` | `fsd-prep` |
| Fry | `fsd fry done` or `fsd fry skip`, for each task | `fsd-fry` |
| Taste | `fsd check takeout` | `fsd-taste` |

One call of `fsd-fry` covers every task closed in that session. The verdict `smaller` does not close the Craving: it is written, and the Craving is done again. The Fry is closed when the donut has at least one task for each item of the Prep and every task is `done` or `skipped`. A task started again loses its record. The Taste closes on the `taste.md` of that moment: a later change opens it again.

**Beginning a stage.** A stage begins only when the one before it is closed, with its record and with its file unchanged since. The check of each stage says so.

**Approving.** The user still decides. The approval no longer carries their words: the date and the sha are enough. A finding the user accepts in the Taste carries the reason, not their words.

**Handing over.** Closing a stage prints the skill of the next one, and the stage skills say to call it. `fsd-expediter` is the workflow: the whole flow in a drawing made of box characters, then each stage in short topics with its skill. It names the six stage skills and no other.

**Going back.** A message about something broken names the skill of the stage it belongs to.

**A donut begun before this version.** Its closed stages have no record, so they are done again. `fsd donut redo <donut>` first copies the donut whole to `before/` inside it, then reopens its stages: approvals taken out, tasks back to `pending`, status `planning`. The documents, `proofs.md` and `taste.md` stay in place as the starting text, and the accepted state of the tests is kept, so a test weakened before is still found.

**No maximum.** No stage skill or template sets a number of lines for its document.

## Inputs

- `fsd called <skill> [--from <folder>]`: one of the seven names above, and the folder the skill was opened from, whose `SKILL.md` gives the version (`unknown` with none). The session comes from `CLAUDE_CODE_SESSION_ID`. The project is the current folder or the nearest one above it with `bakery/` or `.fsd/`; the user's home is never one.
- `fsd approve <craving|flavor|rise|prep> [donut]`: `--user` no longer exists. The Craving keeps `--verdict` and `--why`.
- `fsd check rise [donut] --approved`: new option, as in the other three.
- `fsd donut redo <donut>`: a donut in `bakery/bench/`.

## Outputs and messages

- `fsd called`, recorded: `fsd: <skill> recorded for this session`, exit 0. Not recorded: `fsd: <skill> not recorded: <why>`, exit 0, so the skill still opens.
- A stage skill the agent cannot call, in `fsd called` and `fsd donut new`: `warning: the agent cannot call <skill> (run: fsd install skill <skill>)`, one line for each.
- Closing with no record: `<stage> not closed: <skill> was not called in this session (call the skill <skill>, then run this again)`, exit 1, nothing written.
- Closing with no session: `<stage> not closed: no Claude Code session here (open Claude Code and call the skill <skill>)`, exit 1.
- Closed: today's line, then `next: call the skill <next skill>`. After `smaller`, the next is `fsd-craving`. A declined Craving and the Taste print no next.
- The Fry is not closed: `Fry not closed: open tasks <n>, <n> (call the skill fsd-fry)`, or `Fry not closed: <n> of <m> items of the Prep have a task (call the skill fsd-fry)`.
- The stage before is not closed: `<Stage> not closed (call the skill <skill>, then fsd approve <stage> <donut>)`, or `<Stage> changed after approval, sha <old> now <now> (…)`, exit 1.
- Approved with no record: `<Stage> approved with no record of <skill> (run: fsd donut redo <donut>)`, exit 1.
- `fsd donut redo`: `donut <donut> reopened: its records are in bakery/bench/<donut>/before`, then `next: call the skill fsd-craving`.
- `before/` already there: the copy goes to `before-2`, and so on, and the message says so.
- `fsd donut redo` on a donut with nothing to redo: `donut <donut> has nothing to redo`, exit 0.
- In `donut.yaml`: `stages: { <stage>: { skill, version, session, at } }`. The Taste also has `sha`, of its `taste.md`. In each task file: `closedWith`, with the same four.

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | a stage closes without its skill | A2 |
| N2 | a stage done with its skill is refused | A3 |
| N3 | a refusal does not say which skill to call | A4 |
| N4 | the record shows a skill that was not called | A5 |
| N5 | the work begins with no warning when a skill cannot be called | A6 |
| N6 | a document or an approval that existed is changed or lost by the update | A7 |

## External behavior

| Behavior relied on | Verified by | Evidence |
| --- | --- | --- |
| A command injected in a skill runs when the agent opens it, and sees the same session as the skill: `session=2761e57b-c8d4-4b2a-a19b-3b219aa4c04d env=2761e57b-c8d4-4b2a-a19b-3b219aa4c04d` | test | bakery/bench/closed-circuit/probe.md:7 |
| The same when the user types the skill | test | bakery/bench/closed-circuit/probe.md:8 |
| With nobody to answer, the default mode denies the skill: `Execute skill: probe-stage` | test | bakery/bench/closed-circuit/probe.md:9 |
| A skill whose command fails still opens when an `echo` follows: `fsd did not record this skill` | test | bakery/bench/closed-circuit/probe.md:10 |
| The agent opens a skill allowed by a rule in the default mode: `session=fc68de1e-f643-454c-ae62-efeffad8296f env=fc68de1e-f643-454c-ae62-efeffad8296f` | test | bakery/bench/closed-circuit/probe.md:11 |
| A sub-agent has the session of the one that started it: `env=ad9c21eb-0cc0-4e6c-ae4f-c830b3cf2d78` | test | bakery/bench/closed-circuit/probe.md:12 |
| The session id reaches every shell command and changes on `/clear` | doc | https://code.claude.com/docs/en/env-vars |
| Injected commands can be turned off by a setting, and in the auto mode may be left for the agent to run | doc | https://code.claude.com/docs/en/skills#inject-dynamic-context |

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| The injected command did not run | the skill tells the agent to run `fsd called <skill>` itself before going on | the agent is reading the skill, so the record is true | y - Q5 delegated |
| A task skipped, not done | asks for the skill too | skipping also closes the task | y - Q5 delegated |
| A donut already in `bakery/rack/` or `bakery/fridge/` | untouched | out of scope in the Craving | y - Q5 delegated |
| Approvals written before, with the user's words | still read | the records must be kept | y - Q5 delegated |
| Someone runs `fsd called` by hand without the skill | not prevented; no message suggests it | fraud is out of scope in the Craving | y - Q5 delegated |

**Open questions:** none - all resolved or logged above.

## Answers

- Q1 how long one call of the skill counts (recommended: the session, the Fry included): "as demais pergntras siga quue tu reomendou" - A2, A3
- Q2 the user's words in the acceptance of the Rise: "nao precisa minhas palavras em nenhum aceite, isso nao acrescenta em nada" - A8, A9
- Q3 donuts in progress when the version arrives: "serao refeitos, mantendo criteriosamente os registros" - A7
- Q4 what must never happen (recommended: N1 to N6): "as demais pergntras siga quue tu reomendou" - N1, N2, N3, N4, N5, N6
- Q5 how to go on: "aceito a execucao de tudo de forma autonoma, parando apenas ao fim do donut" - Assumptions

## Acceptance

### A1 Opening a skill records it

WHEN one of the seven skills is opened in a Claude Code session THEN `fsd called <skill>` SHALL record it for that session, print `fsd: <skill> recorded for this session` and exit 0.
- run from a folder inside the project → recorded in the project; no project, no session or an unknown skill → `not recorded: <why>`, exit 0, nothing written

### A2 A stage does not close without its skill

IF the skill of a stage was not called in the current session THEN the command that closes the stage SHALL exit 1 and leave every file of the donut as it was.
- each of the six stages; `taste.md` changed after the Taste closed, in a session with no call → refused; the skill called in another session → refused; another skill called → refused; no session → refused

### A3 A stage done with its skill closes

WHEN the skill of a stage was called in the current session and the stage has no other problem THEN the command that closes it SHALL exit 0.
- two tasks closed with one call of `fsd-fry` → both close; `fsd donut takeout` right after the Taste → moves; a check run later from a terminal with no session → ok

### A4 A refusal names the skill to call

IF a stage is refused for want of its skill, of the stage before or of an approval THEN the message SHALL contain the name of the skill to call, or the `fsd donut redo` that comes first.

### A5 The donut shows which skill did each stage

WHEN a stage closes THEN the donut SHALL carry `skill`, `version`, `session` and `at` for it, equal to the recorded call, and carry nothing for a stage that did not close.
- a failure in the middle of an approval → neither the approval nor the record; the Fry → in each task file; a task started again → no record; a stage closed again → the new record replaces the old one

### A6 A missing skill is told before the work

IF the agent cannot call one of the six stage skills THEN `fsd donut new` and `fsd called` SHALL print `warning: the agent cannot call <skill> (run: fsd install skill <skill>)`.
- a skill linked by hand in `.claude/skills/` → no warning; a broken link → warning

### A7 A donut begun before is redone with its records kept

WHEN the user runs `fsd donut redo <donut>` THEN the CLI SHALL copy every file of the donut to `before/`, byte for byte, before it reopens the stages.
- `README.md`, links and folders are copied too; run twice → the second changes nothing; a copy that fails → the donut is as it was; until it runs, the update alone changes no file

### A8 No approval asks for the user's words

WHEN `fsd approve <stage>` runs with no `--user` THEN the CLI SHALL write an approval with the date and the sha, and no words.
- the Craving → verdict, why and sha; `--user` → unknown option; a finding closed with `accepted - <why>` → `fsd check takeout` takes it

### A9 A stage waits for the one before

IF the stage before is not closed THEN the check, the approval and, for the Fry, `fsd fry add` and `fsd fry start` SHALL exit 1 and name that stage.
- a Prep with no Rise → refused; a Flavor changed after its approval → the Rise, the Prep and the Fry are refused; the Taste with an open task, or fewer tasks than items in the Prep → refused; a donut in `bakery/rack/` or `bakery/fridge/` → not asked

### A10 A closed stage hands over

WHEN a stage closes THEN the CLI SHALL print `next: call the skill <next skill>`, and each stage skill SHALL end by calling the next one.
- every item of the Prep with its task and every task closed → `fsd-taste`; an open task or fewer tasks than items → `fsd-fry`; the Craving `smaller` → `fsd-craving`; the Craving declined → no next line

### A11 The expediter is the workflow

The skill `fsd-expediter` SHALL hold the whole flow as one drawing of box characters, followed by one topic for each stage with what it does, its skill, what the user decides and when it is closed, and SHALL name no skill beyond the six of the stages.
- `fsd-bakery-donuts` sends the building and the closing of a task to `fsd-fry`

### A12 No stage sets a maximum of lines

The six stage skills and their templates SHALL contain 0 limits on the number of lines of a document.

### A13 The skills record themselves in Claude Code

WHEN a real Claude Code session opens a stage skill of an installed project THEN the record of that skill SHALL be there before the first command the agent gives after the skill opened.
- in the auto mode; typed by the user in the default mode; a command in the same message as the call of the skill was given before the skill was read, and does not count
