---
name: fsd-expediter
description: Drives an fsd delivery through its whole chain in order (Craving, Flavor, Rise, Prep, Fry, Taste, Takeout), finding the first broken stage of a donut from its files and the fsd check gates alone, running the skill of that stage and stopping at every decision of the user, then reading the chain again. Use when the user asks to start, continue, resume or drive a donut end to end, or asks what the next step of a delivery is. Do NOT use for writing a stage document itself (each stage has its own skill), for approving in the user's place, or for archiving a donut. Triggers on "expediter", "workflow", "drive the donut", "next stage", "next step of the delivery", "run the chain", "continue the delivery".
license: Proprietary. See LICENSE
metadata:
  author: Frederico Jacobi
  version: 1.0.0-alpha.4
---

# fsd-expediter — drives the chain of a delivery

The Expediter calls each stage of a delivery in the order of the chain. It reads the stage from files and gates, never from the conversation, and it judges nothing: each stage skill writes its document, each gate decides, and the user decides at every stop. It never writes a stage document, never writes or edits an `**Approved**` or `**Verdict**` line, and never runs `fsd donut archive`.

## Instructions

### Step 1: Stand at the project root and name the donut

Run every command from the project root. Take the donut slug from the user. When the user names none, run `fsd check craving --approved` without a donut: with one donut in progress the gate uses it, and with several it lists them in `more than one donut in progress (<a>, <b>): name one`; ask the user which. A brand-new delivery has no donut folder yet: run `fsd donut new "<title>"` with the user's title first, only then, and its slug is the donut. A check that prints `uses the old layout (run: fsd donut migrate)` means the project still has the old layout: tell the user, and run `fsd donut migrate` only when they agree.

**Expected result:** one donut slug, passed explicitly to every command from here on.

### Step 2: Find the first broken stage

First run `fsd donut list --all --json` (without `--all` it leaves out the rack and the fridge): when the donut is in `bakery/rack/` or `bakery/fridge/`, the delivery is handed over. Tell the user it is already done, archived or declined (`status: declined`) and stop: run no stage, no `fsd donut new`, and suggest no next action. The same holds when a check prints `donut <donut> already done` or `already archived`: that is the answer, not a failure. Otherwise read this table from the top. Run the check of each row in order; the current stage is the **first row whose condition fails**. Stop reading there: a later row is never run while an earlier one is broken, even when its files exist (a Flavor changed after approval sends the delivery back to the Flavor, wherever it was).

| # | Stage | Closed when | Runs |
| --- | --- | --- | --- |
| 1 | Craving | `fsd check craving <donut> --approved` prints `craving check: ok` | `fsd-craving` |
| 2 | Flavor | `fsd check flavor <donut> --approved` prints `flavor check: ok` | `fsd-flavor` |
| 3 | Rise | `fsd check rise <donut>` prints `rise check: ok` | `fsd-rise` |
| 4 | Prep | `bakery/bench/<donut>/prep.md` exists and `fsd check prep <donut> --approved` prints `prep check: ok` | `fsd-prep` |
| 5 | Fry | `fsd donut list --json` shows one task per `### <n>` item of the Prep's `## Delivery order`, every one `done` or `skipped` | `fsd-fry`, for the next Prep item with no closed task |
| 6 | Taste | `bakery/bench/<donut>/taste.md` exists and `fsd check takeout <donut>` prints `takeout check: ok` | `fsd-taste` |
| 7 | Takeout | the donut is in `bakery/rack/` (checked first, before row 1) | ask the user, then `fsd donut takeout <donut>` |

Only these commands read the stage: they write nothing. Never probe with `fsd check taste`: it writes `proofs.md`, and only `fsd-taste` runs it.

When row 1 passes, read the `**Verdict**` of `bakery/bench/<donut>/craving.md` before row 2 (`build`, written before, is `bake`). On `not now` or `do not build`, stop: tell the user the delivery was declined and run no stage. On `smaller`, the current stage is the Craving again: run `fsd-craving` for the smaller delivery.

**Expected result:** the current stage, with the output of the check that failed.

### Step 3: Run the stage

Run only the skill or the command of the current row, following that skill's own steps. Run one stage at a time. When a stage's gate keeps failing, show its output and run the same stage again; never skip to the next row.

**Expected result:** the stage skill ran until its own stop.

### Step 4: Stop at each decision of the user

Stop and wait for the user wherever the stage stops: the verdict of the Craving, the approval of the Flavor, the presentation of the Rise, the approval of the Prep, the confirmation before `fsd donut takeout`. The stage skill writes the user's decision with `fsd approve`, only with the user's words; the Expediter never approves in the user's place. With no decision, nothing moves.

**Expected result:** the user's decision, written by the stage skill, or the drive paused.

### Step 5: Read the table again

After each decision, go back to Step 2 and read the table from the top. The drive ends when row 7 holds, or when the Craving was declined.

**Expected result:** the next stage, or the delivery handed over.

## Examples

**User says:** "Continue the export-report delivery."

**Actions:** run `fsd check craving export-report --approved` (`ok`, verdict `bake`), `fsd check flavor export-report --approved` (`ok`), `fsd check rise export-report` (`ok`), find `bakery/bench/export-report/prep.md` and run `fsd check prep export-report --approved`, which prints `flavor.md: changed after approval, sha 3f9a1c2b4d5e now 8b2e04d1c3f6`; the first broken row is the Flavor, so run `fsd-flavor`, present the change and stop.

**Result:** the delivery is back at the Flavor, waiting for the user's approval; no Fry task was touched.

**User says:** "Drive the double-emails donut."

**Actions:** `fsd check craving double-emails --approved` passes; the `**Verdict**` is `do not build`.

**Result:** the Expediter says the delivery was declined and runs no stage.

## Troubleshooting

**Error:** `more than one donut in progress (<a>, <b>): name one`.
**Cause:** no donut was named and several are in progress.
**Solution:** ask the user which donut, then pass it to every command.

**Error:** a stage document exists, but an earlier gate fails.
**Cause:** an earlier document changed after its approval, or was never approved.
**Solution:** run the earlier stage; the table always wins over the files that exist.

**Error:** the user asks to skip a stage or to approve for them.
**Cause:** that is a decision only the user writes, through a stage skill.
**Solution:** explain which gate stops the delivery and what the stage skill needs from them; never write the approval line.
