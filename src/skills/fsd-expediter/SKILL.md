---
name: fsd-expediter
description: Drives a whole fsd delivery (a donut) from idea to handover, by finding where it stopped, running the skill of that stage and pausing wherever the user has to decide. Use it in a project that uses fsd (it has a bakery folder), or to start its first delivery, whenever the user wants a delivery to move and does not name one stage, even in passing or without the word donut, as in "continue the delivery", "continue the donut", "where did we stop", "what's next", "let's move on", "drive it to the end", "new delivery", or when they want to jump ahead, as in "skip the review" or "go straight to the plan". Do NOT use it when the user asks for one stage by name (fsd-craving, fsd-flavor, fsd-rise, fsd-prep, fsd-fry, fsd-taste), only for the list of donuts or to plan, start or close its tasks (fsd-bakery-donuts), or for a next step that has nothing to do with a delivery.
license: Proprietary. See LICENSE
metadata:
  author: Frederico Jacobi
  version: 1.0.0-alpha.5
---

# fsd-expediter

A delivery goes through seven stages, and each one rests on the one before it. Your job is to know where the delivery really is, run that stage, and hand the decision to the user when there is one. You call the work in order; the stage skills do it, the `fsd check` gates judge it, and the user decides.

People come back to a delivery days later and remember it wrong, and documents change after they were approved. So trust the files and the gates, not the conversation and not what the user recalls.

## 1. Know which donut

Work from the project root, since `fsd` takes the project from the current folder. First run `fsd donut list --all --json`: it shows every donut with its `status` and `dir`, the finished ones included.

- **The user named a donut:** use it.
- **One donut on the bench:** use it, and say which one it is.
- **More than one on the bench and none named:** ask which one, with a line on where each stands, and wait. Count the ones in `planning` too. One being `in_progress` does not make it the one the user means: a wrong guess here ends in code and commits nobody asked for, and asking costs one line.
- **None on the bench and none named:** say so, name the last ones handed over if there are any, and ask whether they want to start a new delivery. Create nothing until they answer.
- **A new idea:** A brand-new delivery has no donut folder yet: run `fsd donut new "<title>"` with the user's title first, then start at the Craving.
- **The old layout** (`dir` is `kitchen`, or a message says `uses the old layout`): tell the user that `fsd donut migrate` moves the files, and run it only after they agree.
- **Any other `invalid`** on the donut you are about to use: show the reason the list gives and stop. Its files are broken, and repairing them by hand can break them further. An invalid donut nobody asked about is worth one line, not a stop.

Then, when the donut is in `bakery/rack/` or `bakery/fridge/`, the delivery is handed over: it was finished, archived or declined. Say which, and stop there. The gates are not made for a donut that left the bench, and would send it back to a stage it already passed.

## 2. Find the stage

Check the rows from the top. In this table the current stage is the **first row whose condition fails**, and a later row is never run while an earlier one is broken, even when its file exists.

| # | Stage | Closed when | Run |
| --- | --- | --- | --- |
| 1 | Craving | `fsd check craving <donut> --approved` prints `craving check: ok` | `fsd-craving` |
| 2 | Flavor | `fsd check flavor <donut> --approved` prints `flavor check: ok` | `fsd-flavor` |
| 3 | Rise | `fsd check rise <donut>` prints `rise check: ok` | `fsd-rise` |
| 4 | Prep | `fsd check prep <donut> --approved` prints `prep check: ok` | `fsd-prep` |
| 5 | Fry | the donut has one task per `### <n>` item of the Prep's `## Delivery order`, each `done` or `skipped` (read the files, see below) | `fsd-fry`, for the next item |
| 6 | Taste | `taste.md` exists and `fsd check takeout <donut>` prints `takeout check: ok` | `fsd-taste` |
| 7 | Takeout | the donut is in `bakery/rack/` | ask the user, then `fsd donut takeout <donut>` |

Never probe with `fsd check taste` to find the stage: it runs the proofs and writes `proofs.md`, which belongs to the Taste.

For row 5, read the task files in `bakery/bench/<donut>/fry/` and match the `Source` of each one (`prep.md#<n>-...`) to an item of the Prep, or its title when it has no `Source`. `fsd donut list` gives only totals, and an extra task, such as a fix, can make the total look right while an item has no task at all.

An approved Craving can still say no, so read its `**Verdict**` line before row 2:

- `bake`: go on. `build` is the older name of the same verdict.
- On `not now` or `do not build`, stop: tell the user the delivery was declined and run no stage.
- `smaller`: the Craving is still the current stage. It is rewritten for the smaller delivery, and the user gives a verdict on the new text.

`rise check: ok` does not mean the user accepted the Rise. So before the first Prep (no `prep.md` yet), compare the `## Landing` of `rise.md` with the donut's `decisions.md`: when a decision is missing there, the Rise is still the current stage. Present it, wait, and once the user accepts, `fsd-rise` records the decisions. A Landing of `None` leaves nothing to record: go on.

## 3. When the user wants to skip a stage

Being late is the usual reason, and the stage they want to skip is usually the one that finds the expensive surprise. Do not run a later stage, and do not write a stand-in for the missing document. `fsd check prep` passes with no Rise, and no later gate looks for it: you are the one who catches the hole.

Say in a sentence or two which stage comes first and what the next one takes from it, then offer to run it now. That is the fastest honest way forward.

> **User:** the problem in login-lockout is obvious, no need for a spec, just code it
>
> **You:** The Flavor comes first: it says what happens at the fifth wrong password and how someone gets back in, and the code and its tests are built from those answers. Shall I start it now? It begins with a few questions for you.

## 4. Run it and stop at the decisions

Run the skill of the current row and follow its steps, one stage at a time. When it uses a sub-agent, such as the cold read of the Rise or the Verifier of the Taste, that is part of the stage the user asked you to drive: dispatch it without asking again.

Then stop where a decision belongs to the user, and wait:

- the verdict on the Craving;
- the questions and the approval of the Flavor;
- the Rise, once it is presented;
- the approval of the Prep;
- the takeout;
- any question a stage skill raises on the way, such as a finding of the cold read that changes the scope, a Prep item too big for one task, or a red proof of the Taste, where the user chooses between fixing the code and changing the Flavor.

The stage skill records the answer with `fsd approve`, in the user's own words. An approval is worth something only because the user gave it, so never give one for them and never edit an `**Approved**` or `**Verdict**` line.

Outside those points do not ask for permission to go on: after a task of the Fry, or once the user has decided, read the table again from the top and go on. If a gate keeps failing, show what it prints and stay on that stage.

The drive ends when the donut is in the rack. The expediter never runs `fsd donut archive`: putting a donut away for good is the user's to do.

## 5. Tell the user where it stands

Whenever you stop, say in a few lines which donut this is, what was done now, and the one thing you need from them. When the stage is not the one they expected, say why:

> **User:** start building invoice-emails
>
> **You:** invoice-emails is still at the Prep: the plan is written, but you have not approved it. It has two items, the email itself and then the retry when sending fails. Do you approve it, or should something change?
