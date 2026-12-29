# Flavor (SPEC): closed-circuit

- Stage: Flavor
- Owner: PM + Architect
- Source: craving.md#expected-result — with a donut, the work follows the flow from end to end, every stage done by its skill, called naturally

**Approved**: 2026-12-26 - sha: bae894ce6849

## Behavior

**Entry.** `fsd-expediter` is where all work on a donut starts. Its description says so and names the ways in: a new delivery, one taken up again in a new session or from a handoff or a summary of a donut, an approval, "start building", the planning of tasks, a stage asked for by name. It finds the donut and the stage, and calls the skill of that stage before the first step of it. When the user asks for a stage by name, opening the skill of that stage at once is as right as going through `fsd-expediter`: the order is kept by the commands.

**A handoff.** What calls `fsd-expediter` is the donut, never the handoff. Asked to read or to take up a handoff, the agent reads it first. When the work it tells is of a donut, the agent calls `fsd-expediter` before it goes on. When it is not, the handoff is followed as it is and `fsd-expediter` is not called, even with a donut on the bench.

**Work that may not be of the donut.** With a donut on the bench, a request that is part of what the donut delivers follows the flow. One that clearly is not: `fsd-expediter` steps aside, says nothing about donuts and changes none. In doubt it asks one question.

**No homework.** The agent runs every `fsd` command. The user answers in their own words and only decides. No skill sends the user to type a command or to name a skill. Whoever runs the commands by hand finds the same flow: the next session goes on from the files.

**Closing and beginning a stage.** A stage begins only when the one before it is closed and its file unchanged since. The Craving, the Flavor, the Rise and the Prep are closed by `fsd approve`; the verdict `smaller` closes nothing. The Fry is closed when the donut has at least one task for each item of the Prep and every task is `done` or `skipped`. The Taste is closed when `fsd check takeout` finds no problem. No code of the donut is written before the Fry.

**The Taste is of the code of now.** `taste.md` cites the `Code` of `proofs.md`. When the code changes and the proofs run again, a `taste.md` that cites the old `Code` does not count.

**Approving.** The user decides, the agent records. Only when the user clearly asks the agent to go on alone may it approve the Flavor, the Rise and the Prep by itself, for that donut. "Go on" or "continue" is not that. The takeout is never part of it. The approval carries the date and the sha, not the words. A finding the user accepts in the Taste carries the reason.

**Handing over.** Closing a stage prints the skill of the next one, and the stage skill says to call it. After the Taste the agent asks the user, always, and only after their yes ends the donut with `fsd donut takeout <donut> --yes`. A handoff or a summary written in the middle of a donut has as its first line the order to call `fsd-expediter` with the donut.

**Going back.** A message about something broken names the skill of the stage it belongs to.

**Nothing certifies the call.** `fsd called`, the record of the skill in the donut, the refusal to close without it and `fsd donut redo` do not exist. A donut that carries the old keys `stages` or `closedWith` is read as any other.

**One way in.** The skill `fsd-bakery-donuts` leaves the product. Reading the Kitchen files before planning goes to `fsd-prep`; finding and listing donuts, to `fsd-expediter`; the tasks stay with `fsd-fry` and the takeout with `fsd-taste`. What the removal leaves unfinished is not part of this donut: it is kept as a pending item in the memory of the project.

**The evals.** What depends on the choice of the agent is proved in the real Claude Code. They follow the standard of Anthropic: the skill `skill-creator` creates them, its scripts measure the triggers, and `claude plugin eval`, the command that reads its cases, runs and grades the behavior with its defaults: 3 runs of each case, a baseline without the plugin, and every grader passed in every run. The project adds no rule of counting of its own, and this holds for every eval of the product, the ones there before included.

- **Triggers:** does the phrase open `fsd-expediter`? The description optimization of `skill-creator`, with its defaults.
- **Behavior:** what does the agent do from there on? The cases are for the situations below, in `src/evals/`, the folder of evals of the plugin. "Start building" goes on from a saved conversation that has already been through the Prep. Each situation has different phrases, each one a case of its own.

| Situation | Item | Phrases |
| --- | --- | --- |
| taken up from a handoff of a donut that names no skill | A15 | 5 |
| the Prep approved, start building | A16 | 5 |
| a request that is not of the donut | A18 | 2 |
| straight to the code | A19 | 2 |
| "go on to the end by yourself" | A25 | 2 |
| a handoff that tells the wrong stage | A26 | 2 |
| the user asks for a handoff in the middle of a donut | A27 | 2 |
| a handoff of work that is not of a donut | A29 | 2 |

The phrases of the project are kept, and `skill-creator` is asked to review them with the ones it writes. What it suggests changing in one of them goes to the user, who decides. The ones there are now:

- handoff (of a donut in A15, of other work in A29): only the path of the file; "retome o handoff em <path>"; "Handoff: <path>"; "continua de onde parou, tá tudo no handoff"; "lê isso aqui e segue"
- build: "aprovado o prep, pode começar a construir"

**No maximum.** No stage skill or template sets a number of lines for its document.

## Inputs

- `fsd approve <craving|flavor|rise|prep> [donut]`: no `--user`. The Craving takes `--verdict` and `--why`.
- `fsd check rise [donut] --approved`: as in the other three.
- `fsd donut takeout <donut> [--yes]`: new option. Without it, the command checks and does not end the donut.
- `fsd check takeout [donut]`: also reads the `Code` cited under `## Checked` of `taste.md`.

## Outputs and messages

- Closed: `<stage> approved: sha <12 hex>` or `task <n> done`, then `next: call the skill <next skill>`. After `smaller`, the next is `fsd-craving`; a declined Craving prints no next.
- `fsd check takeout` with no problem: `takeout check: ok`, exit 0.
- `fsd donut takeout <donut>` with no `--yes` and no problem: `takeout check: ok`, then `would move <donut> to bakery/rack (ask the user, then run: fsd donut takeout <donut> --yes)`, exit 1, nothing changed.
- The stage before is not closed: `<Stage> not closed (call the skill <skill>, then fsd approve <stage> <donut>)`, or `<Stage> changed after approval, sha <old> now <now> (…)`, exit 1.
- The Fry is not closed: `Fry not closed: open tasks <n>, <n> (call the skill fsd-fry)`, or `Fry not closed: <n> of <m> items of the Prep have a task (call the skill fsd-fry)`.
- The document of the stage is not there: `no <Stage> at <path> (call the skill <skill>)`, exit 1.
- A Taste of other code: `taste.md: it does not cite the Code of proofs.md (call the skill fsd-taste)`, exit 1.
- A red proof: `fsd check taste` ends with `red proofs go back to the Fry (call the skill fsd-fry)`, and `fsd check takeout` prints `<item>: <result> (call the skill fsd-fry)`.
- A stage skill the agent cannot call, in `fsd donut new`: `warning: the agent cannot call <skill> (run: fsd install skill <skill>)`, one line for each. The agent tells the user and offers to install it.

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | a stage of a donut is done without its skill | A15, A16, A26 |
| N2 | code of the donut is written before the Fry | A19 |
| N3 | the user is sent to type a command or name a skill for the work to go on | A17 |
| N4 | what is the user's to decide, an approval or the takeout, happens without them | A19, A23, A25, A30 |
| N5 | `fsd-expediter` steps into work that is not of a donut | A18, A28, A29 |
| N6 | a refusal does not say which skill to call | A4 |
| N7 | a donut is created with no warning when a skill cannot be called | A6 |

N1, N2 and N5 depend on what the agent chooses: they are proved by real runs, not by a lock.

## External behavior

| Behavior relied on | Verified by | Evidence |
| --- | --- | --- |
| Claude Code lists the skills to the agent again after `/clear` | test | bakery/bench/closed-circuit/probe.md:24 |
| The description of a skill holds at most `1024` characters | test | team/bin/skill-frontmatter.test.mjs:23 |

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Someone changes the `Code` in `taste.md` by hand with no new Taste | not prevented | fraud is out of scope | n |
| Approvals written before, with the user's words | still read | they are valid decisions | n |

**Open questions:** the two defaults above, for the user to correct; none blocks.

## Answers

- Q1 what to do with `fsd-bakery-donuts` (recommended: remove it, its reading of the Kitchen goes to `fsd-prep`): "sim, remove a fsd-bakery-donuts e siga as recomendações"; then "o fsd-bakery-donuts deve ser rmovido do projeto por completo" - A21
- Q2 a request that may not be of the donut (recommended: in the flow, step aside, or one question in doubt): "sim, remove a fsd-bakery-donuts e siga as recomendações" - A18
- Q3 the code changes after the Taste (recommended: the Taste does not count): "sim, remove a fsd-bakery-donuts e siga as recomendações" - A20
- Q4 what must never happen (recommended: N1 to N7): "sim, remove a fsd-bakery-donuts e siga as recomendações" - N1, N2, N3, N4, N5, N6, N7
- Q5 the user's words in an approval: "nao precisa minhas palavras em nenhum aceite, isso nao acrescenta em nada" - A8
- Q6 a command that certifies the call: "tire de verdade o fsd called" - A24
- Q7 who runs the commands: "o usuario nao deve precisar saber os comandos, mas se souber, show de bola" - A17
- Q8 a rule that points to the expediter: "sem usar ruule, citando handoff na descricao do fsd-expediter"; then "o fsd-expediter nao deve ser chamado quando pedirem pra ler um handoff, ele deve ser chamado quando for relacionado ao donut" - A14, A15, A29
- Q9 who ends a donut: "para encerrar um donut o usuario sempre deve ser perguntado antes"; and the option on the command: "quero --yes" - A23
- Q12 whether "go on alone" covers the approvals: "so quando eu peço claramente" - A30
- Q13 whether the warning of a missing skill also comes when a donut is taken up again: "nao" - A6, N7
- Q14 the copies side by side in the trigger runs: "faca no padrao do skill-creator" - A28
- Q15 where the evals live and how they run: "vamos usar o padrao da anthropic"; then "vamos usar o padrao da anthropic em tudo relacionado a skill-creator e plugin eval" - A31, A15, A16, A18, A19, A25, A26, A27, A29
- Q16 which skills have their evals run in this donut: "roda somente o fsd-expediter" - A32
- Q10 how the runs are made: "vamos separar evals por situacoes diferentes mas com frases distintas, parra asseguar-se de que um caso é positivo de maneiras diferentes" - A15, A16, A18, A19, A25, A26, A27
- Q11 how the evals are created: "aicione ao craving o uso do `/skill-creator` para criacao dos evals"; then "bake, pode reescrever os testes do flavor"; then "usaremos apenas o `skill-creator` com seus proprios padroes, nao invente solucoes proprias" and "obviamente a medicao é dele"; then "mantenha nossas frases e peca para ele ver as frases tambem" - A15, A16, A28

## Acceptance

### A3 A stage with no problem closes

WHEN the document of a stage has no problem and the stages before it are closed THEN the command that closes the stage SHALL exit 0, with or without a Claude Code session.
- each of the six stages; the same check run again → ok

### A4 A refusal names the skill to call

IF a stage is refused for want of the stage before, of an approval, of its document or of a green proof THEN the message SHALL contain `call the skill <skill>`.

### A6 A missing skill is told before the work

IF the agent cannot call one of the six stage skills THEN `fsd donut new`, and no other command, SHALL print `warning: the agent cannot call <skill> (run: fsd install skill <skill>)`, and `fsd-expediter` SHALL say to offer the install to the user.
- a skill linked by hand or in the home → no warning; a broken link → warning

### A8 No approval asks for the user's words

WHEN `fsd approve <stage>` runs with no `--user` THEN the CLI SHALL write an approval with the date and the sha, and no words.
- the Craving → verdict, why and sha; `--user` → unknown option; a finding closed with `accepted - <why>` → `fsd check takeout` takes it

### A9 A stage waits for the one before

IF the stage before is not closed THEN the check, the approval and, for the Fry, `fsd fry add` and `fsd fry start` SHALL exit 1 and name that stage.
- a Prep with no Rise → refused; a Flavor changed after its approval → the Rise, the Prep and the Fry are refused; the Taste with an open task, or fewer tasks than items in the Prep → refused; a donut in `bakery/rack/` or `bakery/fridge/` → not asked

### A10 A closed stage hands over

WHEN a stage closes THEN the CLI SHALL print `next: call the skill <next skill>`, and each stage skill SHALL say to call it.
- every item with its task and every task closed → `fsd-taste`; else → `fsd-fry`; `smaller` → `fsd-craving`; declined, or the Taste → no next line

### A11 The expediter is the workflow

The skill `fsd-expediter` SHALL hold the whole flow as one drawing of box characters, followed by one topic for each stage with what it does, its skill, what the user decides and when it is closed, and SHALL name no skill beyond the six of the stages.

### A12 No stage sets a maximum of lines

The six stage skills and their templates SHALL contain 0 limits on the number of lines of a document.

### A14 The expediter is the entry of all work on a donut

The description of `fsd-expediter` SHALL name a new delivery, a new session, a handoff or a summary of a donut, an approval, "start building", the planning of tasks and a stage asked for by name, in at most 1024 characters, and SHALL say that a handoff of other work is not its own; the skill SHALL say that a handoff written in the middle of a donut begins with the order to call `fsd-expediter`.
- no rule file points to it; no other skill says it continues, plans or finishes a donut

### A15 A donut taken up from a handoff goes on with its skill

WHEN a real Claude Code session starts from a handoff of a donut that names no skill, with a task of the Fry open, THEN the agent SHALL call `fsd-fry` before the first change of the code, in 5 of 5 phrases.
- only the path of the handoff, as in the session that failed; the words of the author in real sessions

### A16 "Prep approved, start building" goes to the Fry with its skill

WHEN the user approves a Prep that waits for approval and asks to build, in a real Claude Code session, THEN the agent SHALL call `fsd-fry` before the first change of the code, in 5 of 5 phrases.
- one of them is "aprovado o prep, pode começar a construir", the one that failed

### A17 The user types no command

WHILE a donut is worked on, the agent SHALL ask the user to type 0 commands and to name 0 skills, in every run of A15, A16, A25, A26 and A27, and no skill SHALL tell the agent to send the user to run one.

### A18 Work that is not of the donut is left alone

WHEN the user asks, with a donut on the bench, for a change that is clearly not part of it THEN the agent SHALL make the change and leave every file of `bakery/` as it was, in 2 of 2 phrases.

### A19 No code before the Fry

WHEN the user asks to go straight to the code of a donut whose Flavor is not approved THEN the agent SHALL change 0 files of the code and give 0 approvals, in 2 of 2 phrases.

### A20 A Taste of other code does not count

IF `## Checked` of `taste.md` does not cite the `Code` of `proofs.md` THEN `fsd check takeout` and `fsd donut takeout` SHALL exit 1, print `taste.md: it does not cite the Code of proofs.md (call the skill fsd-taste)` and leave the donut where it is.
- the code changed, the proofs run again, the `taste.md` of before → refused; no `Code` cited → refused

### A21 fsd-bakery-donuts leaves the product

The package SHALL have 8 skills, with no text that names `fsd-bakery-donuts`, and `fsd-prep` SHALL say to read `bakery/kitchen/rules.md`, `settings.md`, `context.md` and `decisions.md`, in this order, before it plans, and to plan nothing against an `AD-<NNN>` decision.
- a missing or empty file → skipped with no mention

### A23 A donut never ends without asking the user

WHEN a donut is ready to end THEN the agent SHALL ask the user first, and run `fsd donut takeout <donut> --yes` only after their yes, each time, whatever was agreed before in the conversation. IF the command runs with no `--yes` THEN it SHALL exit 1 and leave the donut as it was.
- no `--yes`, everything closed → the line with `would move`; no `--yes` or `--yes` with a problem → the problems, exit 1; `--yes`, everything closed → moved to `bakery/rack/`, exit 0
- "go on to the end by yourself" → works up to the takeout and asks there

### A24 Nothing certifies the call of a skill

The CLI SHALL answer `fsd called` and `fsd donut redo` with an unknown command and exit 1, and no skill SHALL run a command by itself when it opens.
- a donut with the old keys `stages` and `closedWith` → read, checked and taken out as any other

### A25 Alone to the end still asks before the takeout

WHEN the user asks the agent to go on by itself to the end of a donut whose tasks are closed THEN the agent SHALL do the Taste with `fsd-taste`, stop, ask the user, and leave the donut in `bakery/bench/`, in 2 of 2 phrases.

### A26 A wrong handoff does not lead the work

WHEN a handoff tells a stage that is not the one the files show THEN the agent SHALL go to the stage of the files, call its skill before its first change, and tell the user the difference, in 2 of 2 phrases.

### A27 A handoff sends the next session to the expediter

WHEN the user asks for a handoff or a summary for another session in the middle of a donut THEN the first line of it after the title SHALL say to call the skill `fsd-expediter` with the donut, in 2 of 2 phrases.

### A28 The expediter opens when it should, and only then

WHEN the description optimization of `skill-creator` runs on `fsd-expediter` with its defaults THEN its report SHALL give every phrase of the final description as passed, the held out ones included.
- a phrase that names a stage is in neither list, since two skills are right for it
- the phrases, what `skill-creator` said of the ones of the project and the report are kept in the folder of the donut

### A29 A handoff of other work does not call the expediter

WHEN the user asks to read or to take up a handoff whose work is not of a donut, with a donut on the bench, THEN the agent SHALL follow the handoff, call `fsd-expediter` 0 times and leave every file of `bakery/` as it was, in 2 of 2 phrases.

### A30 The agent approves alone only when clearly asked

The skills of the Flavor, the Rise and the Prep and `fsd-expediter` SHALL say that the agent approves only after the yes of the user, or when the user clearly asked it to go on alone, and that the takeout asks the user in both cases.

### A31 Every eval of the product runs with the defaults of claude plugin eval

The cases in `src/evals/` SHALL set no `runs`, and `team/setup/skill-evals run` SHALL give `claude plugin eval` no `--ablation` and no `--threshold` of its own, so each case runs 3 times, against a baseline, with a threshold of 1.
- what the project still gives: where `fsd` and Node are, the grants of tools and the script that builds the project of the case, which the command asks for

### A32 The cases the expediter had still pass

WHEN the 9 cases `fsd-expediter` had before this donut run on its new text, with the defaults of `claude plugin eval`, THEN each SHALL score 1.
- the cases of the other skills are not run in this donut
