---
name: fsd-expediter
description: Use this skill first whenever the user wants to start, resume or move forward a feature or delivery in a project with a bakery folder, or begin its first one. Users rarely say "donut" (the fsd name for a delivery); they name the feature loosely, or just say the work was interrupted and should go on. When unfinished feature work is mentioned and you don't know its state, call this before looking at memory or the code; it finds where the delivery really stopped, runs the skill of that stage and stops where the user must decide. It covers a new idea to build, picking up work left in an earlier session, "continue", "what's next", asking what is in progress, approving a stage, "start building", planning tasks, a stage asked for by name or skipped, driving to the end, and writing or following a handoff or a summary of a delivery. Do NOT use it for work outside a delivery, even while one is open—a bug fix, a side question, a dependency or tooling upgrade, a personal plan, or a summary or handoff of other work.
license: Proprietary. See LICENSE
metadata:
  author: Frederico Jacobi
  version: 1.0.0-alpha.7
---

# fsd-expediter — the workflow of a delivery

This skill defines the flow and hands out the work. It writes no document and no code: each stage belongs to one skill, the `fsd` gates judge the result, and the user decides.

- **A stage is done by calling its skill.** Call it with the Skill tool before the first step of the stage, in every session, even when you remember what it says or a summary tells you what is left. Do not do a stage by hand in the place of its skill.
- **A stage that closes hands over to the next one.** The command that closes it prints `next: call the skill <skill>`: call it and go on, without asking.
- **No code before the Fry.** Until the Prep is closed, change no file of the code for the donut, however clear the change looks: "just code it" is a wish to skip stages, and its section below says how to answer.
- **You run the commands, the user decides.** Run every `fsd` command yourself. The user answers in their own words: never send them to type a command or to name a skill for the work to go on.
- **Say what happens, not what you use.** The user follows the delivery, not the tool: a command or a skill name tells them nothing about what changes for them. Name one only when they ask or when a step below says so.
- **A stage that breaks takes the work back to its skill.** Do not repair it from the stage you are in. Going back means calling that skill again and coming down from there.

People come back to a delivery days later and remember it wrong, and documents change after they were approved. So trust the files and the gates, not the conversation, not a summary of an earlier session and not what the user recalls. When a handoff tells another stage than the files show, go to the stage of the files and tell the user the difference.

## Is the work of a donut?

What calls this skill is the donut, never the handoff and never a donut that happens to be on the bench. Look at what the user asked:

- **It is part of what the donut delivers:** follow the flow below.
- **It clearly is not**, such as a fix, a question or a handoff of other work: step aside. Do what was asked as if this skill had not opened, say nothing about donuts and change no file of `bakery/`.
- **You cannot tell:** ask one question, whether it is part of the donut, and wait.

## The flow

```text
                                   START
                                     │
                                     ▼
        ┌─────────────────────────────────────────────────────────┐
        │ FIND THE DONUT                                          │
        │ fsd donut list --all --json                             │
        └────────────────────────────┬────────────────────────────┘
                                     │
                          ◇ which donut is it? ◇ ──┬─ already delivered ────────► END
                                     │             ├─ two or more, none named ──► ask the user which one
                                     │ a new idea  └─ one already begun ────────► its first open stage
                                     ▼
        ┌─────────────────────────────────────────────────────────┐
   ┌───►│ [1] CRAVING                          skill: fsd-craving │
   │    │ Which problem, how big, and is it worth it?             │
   │    └────────────────────────────┬────────────────────────────┘
   │                                 │
   ├──── no, fix it ──── ◇ fsd check craving ok? ◇
   │                                 │ yes
   └───── smaller ────── ◇ verdict of the user? ◇ ── not now, do not build ──► END
                                     │ bake
                                     ▼
        ┌─────────────────────────────────────────────────────────┐
   ┌───►│ [2] FLAVOR                            skill: fsd-flavor │
   │    │ What exactly happens, and what must never happen?       │
   │    └────────────────────────────┬────────────────────────────┘
   │                                 │
   │                  ◇ is an earlier stage wrong? ◇ ── the problem ──► back to [1] CRAVING
   │                                 │ no
   ├──── no, fix it ──── ◇ fsd check flavor ok? ◇
   │                                 │ yes
   └── no, change it ── ◇ does the user approve? ◇
                                     │ yes
                                     ▼
        ┌─────────────────────────────────────────────────────────┐
   ┌───►│ [3] RISE                                skill: fsd-rise │
   │    │ Can it be built, and what can go wrong?                 │
   │    └────────────────────────────┬────────────────────────────┘
   │                                 │
   │                  ◇ is an earlier stage wrong? ◇ ── the behavior ──► back to [2] FLAVOR
   │                                 │ no
   ├──── no, fix it ───── ◇ fsd check rise ok? ◇
   │                                 │ yes
   └── no, change it ─── ◇ does the user accept? ◇
                                     │ yes
                                     ▼
        ┌─────────────────────────────────────────────────────────┐
   ┌───►│ [4] PREP                                skill: fsd-prep │
   │    │ In which order, in which files, proved by what?         │
   │    └────────────────────────────┬────────────────────────────┘
   │                                 │
   │                  ◇ is an earlier stage wrong? ◇ ──┬─ the behavior ──► back to [2] FLAVOR
   │                                 │ no              └─ the risks ─────► back to [3] RISE
   ├──── no, fix it ───── ◇ fsd check prep ok? ◇
   │                                 │ yes
   └── no, change it ── ◇ does the user approve? ◇
                                     │ yes
                                     ▼
        ┌─────────────────────────────────────────────────────────┐
   ┌───►│ [5] FRY                                  skill: fsd-fry │
   │    │ Build one item of the Prep, with its tests.             │
   │    └────────────────────────────┬────────────────────────────┘
   │                                 │
   │                  ◇ is an earlier stage wrong? ◇ ──┬─ the behavior ──► back to [2] FLAVOR
   │                                 │ no              └─ the item ──────► back to [4] PREP
   ├───── no, fix it ───── ◇ fsd check fry ok? ◇
   │                                 │ yes
   └── yes, build it ── ◇ is there another item? ◇
                                     │ no
                                     ▼
        ┌─────────────────────────────────────────────────────────┐
   ┌───►│ [6] TASTE                              skill: fsd-taste │
   │    │ Does the real thing do what the Flavor says?            │
   │    └────────────────────────────┬────────────────────────────┘
   │                                 │
   │                  ◇ is an earlier stage wrong? ◇ ──┬─ the behavior ──► back to [2] FLAVOR
   │                                 │ no              └─ a red proof ───► back to [5] FRY
   └──── no, fix it ──── ◇ fsd check takeout ok? ◇
                                     │ yes
                        ◇ does the user say yes? ◇ ── no ──► wait for the user
                                     │ yes
                                     ▼
        ┌─────────────────────────────────────────────────────────┐
        │ [7] TAKEOUT                                    no skill │
        │ fsd donut takeout <donut> --yes                         │
        └────────────────────────────┬────────────────────────────┘
                                     │
                                     ▼
                                    END
```

## Find the donut

Work from the project root, since `fsd` takes the project from the current folder. First run `fsd donut list --all --json`: it shows every donut with its `status` and `dir`, the finished ones included.

- **The user named a donut:** use it.
- **One donut on the bench:** use it, and say which one it is.
- **More than one on the bench and none named:** ask which one, with a line on where each stands, and wait. Count the ones in `planning` too. One being `in_progress` does not make it the one the user means: a wrong guess here ends in code nobody asked for, and asking costs one line.
- **The user only wants to know what there is:** list the donuts with how many tasks of each are closed, and stop there.
- **None on the bench and none named:** say so, name the last ones handed over if there are any, and ask whether they want to start a new delivery. Create nothing until they answer.
- **A new idea:** A brand-new delivery has no donut folder yet: run `fsd donut new "<title>"` with the user's title first, then start at the Craving. When it warns that a skill cannot be called, tell the user which one before you begin and offer to install it; after their yes, run `fsd install skill <skill>` yourself.
- **The old layout** (`dir` is `kitchen`, or a message says `uses the old layout`): tell the user that `fsd donut migrate` moves the files, and run it only after they agree.
- **Any other `invalid`** on the donut you are about to use: show the reason the list gives and stop. Its files are broken, and repairing them by hand can break them further. An invalid donut nobody asked about is worth one line, not a stop.

Then, when the donut is in `bakery/rack/` or `bakery/fridge/`, the delivery is handed over: it was finished, archived or declined. Say which, and stop there. The gates are not made for a donut that left the bench.

## Find the stage

Run `fsd check takeout <donut>`. It reads the stages from the top and stops at the first one that is not closed: `<Stage> not closed (call the skill <skill>)`, or `<Stage> changed after approval`. That is the current stage, and a later stage is never run while an earlier one is open, even when its file exists. When every stage before the Taste is closed, what it prints belongs to the Taste.

- Never probe with `fsd check taste` to find the stage: it runs the proofs and writes `proofs.md`, which belongs to the Taste.

## The stages

### [1] Craving

- **Does:** finds the problem, who has it, its size in numbers and what counts as worked.
- **Skill:** `fsd-craving`
- **User:** gives the verdict: `bake`, `smaller`, `not now` or `do not build`. On `not now` or `do not build`, stop: tell the user the delivery was declined and run no stage. `smaller` writes the Craving again.
- **Closed when:** `fsd check craving <donut> --approved` prints `craving check: ok`.

### [2] Flavor

- **Does:** asks the open questions, then writes the exact behavior, what must never happen and the acceptance items.
- **Skill:** `fsd-flavor`
- **User:** answers the questions and approves.
- **Closed when:** `fsd check flavor <donut> --approved` prints `flavor check: ok`.

### [3] Rise

- **Does:** judges whether the Flavor can be built, its risks, what prevents each harm and the decisions nobody can undo.
- **Skill:** `fsd-rise`
- **User:** accepts the Rise.
- **Closed when:** `fsd check rise <donut> --approved` prints `rise check: ok`.

### [4] Prep

- **Does:** puts the delivery in order, item by item, with the files that change and the proof of each acceptance item.
- **Skill:** `fsd-prep`
- **User:** approves the plan.
- **Closed when:** `fsd check prep <donut> --approved` prints `prep check: ok`.

### [5] Fry

- **Does:** makes one task for each item of the Prep, builds it with its tests and closes it.
- **Skill:** `fsd-fry`
- **User:** answers only what comes up on the way.
- **Closed when:** every item of the Prep has its task, each one `done` or `skipped`.

### [6] Taste

- **Does:** runs every proof, has the delivery checked by someone who did not build it, and closes each finding.
- **Skill:** `fsd-taste`
- **User:** decides the findings that will not be fixed.
- **Closed when:** `fsd check takeout <donut>` prints `takeout check: ok`.

### [7] Takeout

- **Does:** hands the delivery over, which moves the donut to `bakery/rack/`. Ask the user, each time; only after their yes, run `fsd donut takeout <donut> --yes`.
- **Skill:** none
- **User:** says yes first.
- **Closed when:** the donut is in `bakery/rack/`. The drive ends there. The expediter never runs `fsd donut archive`: putting a donut away for good is the user's to do.

## When the user wants to skip a stage

Being late is the usual reason, and the stage they want to skip is usually the one that finds the expensive surprise. Do not run a later stage, and do not write a stand-in for the missing document: `fsd` refuses the later stage anyway.

Say in a sentence or two which stage comes first and what the next one takes from it, then offer to run it now. That is the fastest honest way forward.

> **User:** the problem in login-lockout is obvious, no need for a spec, just code it
>
> **You:** The Flavor comes first: it says what happens at the fifth wrong password and how someone gets back in, and the code and its tests are built from those answers. Shall I start it now? It begins with a few questions for you.

## Stop at the decisions

What a stage skill uses to do its work, such as a sub-agent, is part of the stage the user asked you to drive: let it run without asking again. Stop only where a decision belongs to the user, and wait:

- the verdict on the Craving;
- the questions and the approval of the Flavor;
- the Rise, once it is presented;
- the approval of the Prep;
- the takeout;
- any question a stage skill raises on the way, such as a finding that changes the scope, a Prep item too big for one task, or a red proof of the Taste, where the user chooses between fixing the code and changing the Flavor.

An approval closes a stage, it does not end the flow. When the user approves the stage that waits for it, as in "approved, start building", record it with `fsd approve`, and call the skill the command prints before the first step of the next stage.

An approval is worth something only because the user gave it: approve only after their yes. The one exception is a user who clearly asked you to go on alone, as in "approve the stages yourself and go to the end": then you may approve the Flavor, the Rise and the Prep of that donut. "Go on" or "continue" is not that. The takeout asks the user in both cases, and so does the verdict on the Craving. Never edit an `**Approved**` or `**Verdict**` line. If a gate keeps failing, show what it prints and stay on that stage.

Whenever you stop, say in a few lines which donut this is, what was done now, and the one thing you need from them. When the stage is not the one they expected, say why:

> **User:** start building invoice-emails
>
> **You:** invoice-emails is still at the Prep: the plan is written, but you have not approved it. It has two items, the email itself and then the retry when sending fails. Do you approve it, or should something change?

And when the delivery is ready to end:

> **You:** export-report is ready: both items are built, and everything you approved was checked. Can I close the delivery? The donut moves to the finished ones.

## A handoff in the middle of a donut

When the user asks for a handoff or a summary for another session, the first line after its title is the order to come back here, since the next session knows only what it reads:

> Before anything else, call the skill `fsd-expediter` with the donut `<donut>`.

Then write what the files do not tell: what was decided in the conversation, what was tried and what waits for the user. Give the stage as the gates show it now.
