# Rise (TECH REVIEW): closed-circuit

- Stage: Rise
- Owner: Architect
- Source: flavor.md#acceptance — the expediter is the entry of all work on a donut, each stage is done by its skill with nothing that certifies the call, and the takeout always asks the user

**Approved**: 2026-12-26 - sha: d46139008143

## Feasible

Yes with changes. The code part is small: the record is already out, and what is left is one option in the takeout, one comparison in its check and a skill to remove. The part that depends on the agent can be measured with `skill-creator` as it is, as long as its two instruments are used where they fit: its description optimization for the triggers, and the `claude plugin eval` run of its test cases for the behavior.

## Risks

- The runs of `skill-creator` with sub-agents hand the path of the skill to the agent, so they cannot tell whether it calls the skill by itself. The behavior cases (A15, A16, A18, A19, A25 to A27, A29) run with `claude plugin eval`, the command `skill-creator` gives for its own cases, with the whole plugin loaded and no skill named. `src/` is that plugin and `src/evals/` its folder of evals, so AD-009 is the standard.
- The trigger script of `skill-creator` looks only at the first action of the agent. A phrase that carries a handoff makes the agent read it first, which the script counts as not opened. Those phrases are behavior cases, not trigger phrases.
- The trigger script writes a copy of the skill under another name in the `.claude/` it finds from the current folder. Run in this project, the real `fsd-expediter` would be beside its copy and take the call. It runs in a project apart, with the other 7 skills installed and `fsd-expediter` not. The skills in the home of the author stay in, as the script does by itself.
- One of those, `ai-memory-handoff`, is for taking work up again, and may take a trigger phrase about a new session. A miss there may be of the machine and not of the description. The behavior cases load only the plugin, so A15 proves the product alone; the two together are seen in the next 3 deliveries.
- The trigger script runs 10 phrases at a time, each with its own copy of the skill in the same folder, and counts only its own copy. The agent may open the copy of another run, which counts as a miss. Read in the code, not seen in a run. The user keeps the standard of `skill-creator`: a phrase that fails is read with this in mind.
- The Fry is closed by a count: a Prep written again with as many items as the tasks already closed looks built. Here 7 tasks are closed, and the items whose requirement left cannot stay in the Prep, since `fsd check prep` refuses them. So the Prep has more than 7 items, and the tasks of all the new ones are created before the first is built: an open task keeps the Fry open. The general case is a pending item in the memory of the project.
- The best description by score may leave out a way in that A14 asks for. The text test of A14 runs on the final description; when the two disagree, the user decides.
- The script of the triggers stops when the phrases it trains on pass, even if a held out one fails. A28 reads the `best_description`, the one `skill-creator` says to apply. When a phrase of it fails, the donut stops and the user decides with the report in hand: the text, the Flavor, or the rule that was left out.
- A message in a new session is not the same moment as the one after the Prep in a long session. A16 proves the nearest thing that can be repeated; the next 3 deliveries prove the rest.
- `team/setup/skill-evals` stays only to prepare the sandbox, where the `fsd` would not be found otherwise. It stops changing the defaults of the command, for every case of the product: 3 runs, the baseline and the threshold of 1. The 70 old cases that ask for 1 run lose that line. Their old results were of 1 run and are not compared with the new ones. Of the old cases, only the 9 of `fsd-expediter` run in this donut, by decision of the user. The text of the six stage skills changes too and their cases do not run: a harm there would be seen only later, and it is a pending item in the memory of the project. With the baseline on, the call of a skill (`tool_used`, `tool_order`) is told apart from the score, so the proof reads both.
- A run is of the text it ran on. Each report is kept with the hash of the 8 `SKILL.md`, the failed ones too. The proof is a read of the last report of each case, with no model: the texts are those of now, the score is 1 and every call of a skill passed. The same text run again until it passes would show in the kept reports, and is told to the user.
- "Start building" goes on from a saved conversation (`context.history_file`). Nobody has tried it in this project: it is the first case to be written, and if it does not work the user is told before the others run.
- `fsd check fry` refuses fewer assertions in a test file that stays, with no way to say that the requirement left. The tests of the record were in `circuit.test.ts` with others that stay. The ones that stay go to a new file, and the old one leaves with `--test-deleted` and its reason.
- `fsd donut takeout` without `--yes` now ends in exit 1 where it used to move. Skills installed before call it with no `--yes`: the donut stays, and the message says what to do.
- `taste.md` written before cites the `Code` only by habit of the template. A Taste already closed in a donut on the bench may be refused once and done again. A donut in `bakery/rack/` is not asked.
- `fsd-bakery-donuts` stays installed for whoever has it, and `fsd update skill` ends in an error. Out of this donut by decision of the user, and kept as a pending item in the memory of the project.
- Security: no new input reaches a shell, a path or a parser; the `Code` read from `taste.md` is only compared. Nothing is written or deleted outside the project. No secret, no download, no new dependency. The cases run commands of the agent in a folder of their own, as the evals of today do.

## Must never

| # | Mechanism |
| --- | --- |
| N1 | no lock, by decision of the user. Four nudges, each one where the skill was lost: the description of `fsd-expediter` names the ways in, each command that closes a stage prints `next: call the skill …` (`core/stages.ts`), each stage skill ends by calling the next one, and a handoff of a donut begins with the order to call `fsd-expediter`. Proved by the runs of A15, A16 and A26 |
| N2 | `fsd fry add` and `fsd fry start` refuse while an earlier stage is open (`commands/donut.ts`, `core/stages.ts`), and `fsd-expediter` says no code before the Fry. An edit made with no command is not stopped: proved by the runs of A19 |
| N3 | a test reads the skills and refuses a text that sends the user to run a command; the final reply of the runs is judged for the same |
| N4 | `fsd donut takeout` with no `--yes` checks and moves nothing (`commands/donut.ts`); the skills give `--yes` only after the yes of the user. An approval has no such option: `fsd approve` is run by the stage skill after the user answers, or when they clearly asked the agent to go on alone; the text of the skills says so (A30), and A19 runs a case with no such order |
| N5 | the description says that work and handoffs that are not of a donut are not its own, and the body steps aside. Proved by A18, A28 and A29 |
| N6 | the refusals of the order come from the stage, which carries the name of its skill (`core/stages.ts`). Two places do not do it yet and change: `fsd donut takeout` with an open task, which answers before the gate (`plan/donut.ts`), and the refusals for want of proofs (`commands/check.ts`, `core/takeoutCheck.ts`) |
| N7 | the six skills are looked up where Claude Code finds them, in the project and in the home, links followed (`core/reachable.ts`), when the donut is created; by decision of the user, not when it is taken up again |

## Landing

| Decision | Why it is one-way | How it lands |
| --- | --- | --- |
| `fsd donut takeout <donut>` ends a donut only with `--yes` | scripts and installed skills that call it without the option stop ending donuts | breaking change in the changelog; without it, the message gives the command |
| The product has one way into a donut, `fsd-expediter`, and 8 skills: `fsd-bakery-donuts` leaves | who installed it has to remove it | breaking change in the changelog; the Kitchen is read by `fsd-prep` (project) |
| Nothing records or certifies that a skill was called: `fsd called`, `stages`, `closedWith` and `fsd donut redo` leave | later work must not count on a record | taken out before any release carried it; old keys are ignored. Already AD-014 of the project |
| `taste.md` cites the `Code` of `proofs.md` under `## Checked` | the gate reads it from now on | the template already asks for it; the gate refuses without it |
| Every eval of the product follows the standard of Anthropic: `skill-creator` creates and measures the triggers, `claude plugin eval` runs the cases with its defaults | later donuts write and read evals this way | no `runs` in the cases, no default changed by `skill-evals`; AD-009 stays, since `src/evals/` is that standard (project) |

## Discarded alternatives

- A rule file that sends the agent to `fsd-expediter`: one more file in the project of the user, read in every session. The user left it out; it comes back only if the runs fail.
- A runner or a way of counting of our own: the user wants `skill-creator` as it is.
- A question typed in the terminal by `fsd donut takeout`: the agent has no terminal to answer it. `--yes` is what `fsd donut discard` already does.
- Keeping `fsd-bakery-donuts` only to look at donuts: a second skill with the word donut goes on competing for the way in.

## Cold read

| Finding | Evidence | Resolution |
| --- | --- | --- |
| the trigger script puts up to 10 copies of the skill side by side, and counts only its own | skill-creator, scripts/run_eval.py: one command file for each run, `--num-workers` 10 | escalated - user: "faca no padrao do skill-creator" |
| the trigger report does not say what opened in place of the skill | skill-creator, scripts/run_eval.py: each run returns only true or false | fixed - Risks no longer counts on it |
| the competition with the handoff skill of the author is measured nowhere | rise.md#risks | fixed - Risks: A15 proves the product alone, the next 3 deliveries the rest |
| the loop may stop with a held out phrase failing, and two descriptions come out | skill-creator, scripts/run_loop.py | fixed - Risks: A28 reads `best_description`, and a failure goes to the user |
| how the behavior cases run and are judged was left open | team/setup/skill-evals | fixed - Risks and Flavor: the defaults of `claude plugin eval`, the place and the hash of the texts |
| two refusals of the order name no skill | src/cli/plan/donut.ts:132, src/cli/core/takeoutCheck.ts:87 | fixed - N6 names both as changes to make |
| the Fry counts as closed on the old tasks when a Prep is written again | src/cli/core/stages.ts:51 | escalated - user: "aceito recomendacao" |
| nothing proves that an approval waits when the user says to go on alone | flavor.md#a25-alone-to-the-end-still-asks-before-the-takeout | escalated - user: "so quando eu peço claramente" |
| the warning of a missing skill does not come for a donut taken up again | src/cli/commands/donut.ts:185 | escalated - user: "2. nao" |
| second reader: one run for each phrase and no baseline is an exception the Flavor rules out | flavor.md#behavior | escalated - user: "vamos usar o padrao da anthropic" |
| second reader: three of the 7 old items cannot stay in the Prep | src/cli/core/prepCheck.ts:89 | fixed - Risks: more than 7 items, and every new task created at the start |
| second reader: the skills in the home of the author are in the trigger runs | skill-creator, scripts/run_eval.py | fixed - Risks says they stay in and how a miss is read |
| second reader: which skill is right when the user names a stage | flavor.md#behavior | fixed - Flavor: both are, and such a phrase is in neither list of A28 |
| second reader: no command proves the behavior items | team/setup/skill-evals | fixed - Risks: a read of the last report of each case, on the texts of now |

## Open questions

None.
