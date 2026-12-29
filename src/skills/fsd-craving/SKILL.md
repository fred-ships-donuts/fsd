---
name: fsd-craving
description: Writes the Craving (PRD) of an fsd delivery from its template, owned by the PM, answering what problem, for whom, how big it is with the number and its source, what result, what would make it worth having done and what is out, in the donut folder, checked by fsd check craving, then states a verdict and stops for the user's decision. Use when the user brings a new delivery idea or asks for a Craving, a PRD, or the problem to solve. Do NOT use for the later stages of the chain (fsd-flavor and on), for editing a previous document, or for moving donut folders by hand. Triggers on "craving", "PRD", "write the problem", "what problem are we solving", "new delivery idea", "should we build this".
license: Proprietary. See LICENSE
metadata:
  author: Frederico Jacobi
  version: 1.0.0-alpha.6
---

# fsd-craving — Craving (PRD)

Writes the first document of a delivery. Stage: **Craving** (PRD). Owner: PM. Question it answers: what problem, for whom, how big, what result, what counts as worked, what is out, and do we build it?

## Instructions

### Step 1: Read only the input

Read ONLY the user's request (nothing else). Never the whole previous document and never `SPEC.md`. People often arrive holding a solution: recover the problem it answers.

**Expected result:** you know the problem in the user's words, and nothing else was read.

### Step 2: Get the number

Say which number would change the decision before you look it up, then get that one from what the project exposes (a log, a queue, an issue count) or ask the user. Never make one up. When nobody can measure it, write what they told you instead.

**Expected result:** a number with its source, or `Unmeasured - <what people said instead>`.

### Step 3: Look at the example

Look at `templates/craving.example.md` to see the expected size and tone.

**Expected result:** you know how short each section is.

### Step 4: Fill the template

Copy `templates/craving.md` to `bakery/bench/<donut>/craving.md`, the folder `fsd donut new "<title>"` created (`<donut>` is the delivery slug; when the folder is missing, run `fsd donut new` with the user's title first, never create it by hand). Fill every heading (empty = `None`). Keep the `Source` line as the template has it: none, the Craving starts the chain. When `craving.md` is already there, work on it: never copy the template over it.

- `## Evidence`: one `- <the number> - source: <where it came from>` line each, or `Unmeasured - …`.
- `## Success`: `Worked if:` in the problem's own unit, with a number and roughly by when. "It shipped" is not success. `Going wrong:` and `Review:` only when much is at stake.

**Expected result:** `bakery/bench/<donut>/craving.md` with every template heading filled.

### Step 5: Run fsd check craving

Run `fsd check craving <donut>` from the project root. Fix every problem it prints and run it again until it prints `craving check: ok`. The warning `no **Verdict** line` is expected here: the user decides in the next step.

**Expected result:** `craving check: ok`, one clear expected result, and only this stage was written: no other stage of the chain, no edit to a previous document, no folder moved by hand.

### Step 6: State the verdict and stop

Weigh once what would remove the cost without building the thing (change a default, remove the step, do it by hand for the first cases). When the donut holds results that would work apart, you may mention once, in a sentence, that they could be two donuts; it is only a suggestion, and keeping them together is a fine answer. Then state one verdict with the reason: `bake`, `smaller` (something smaller or different), `not now` or `do not build`. Stop. When the user decides, first, for `not now` or `do not build`, make `## Success` read `None - declined`; then run `fsd approve craving <donut> --verdict <verdict> --why "<why>"`. It writes the `**Verdict**` line with the sha of the file; never write that line by hand. A `not now` or `do not build` verdict also moves the donut folder to `bakery/fridge/`. Any later edit to the Craving needs the verdict again.

After `bake`: the command ends with `next: call the skill fsd-flavor`: call it with the donut and go on there, unless the user asked for this stage alone. After `smaller`, write the Craving again for the smaller delivery.

**Expected result:** the user's verdict, written by `fsd approve craving`; `fsd check craving <donut> --approved` prints `craving check: ok`.

## Examples

**User says:** "Analysts can't take the report to a spreadsheet. Let's start a delivery for that."

**Actions:** read only the request, ask how many summaries are copied by hand (the team lead says 14 a week, about 30 minutes each), look at `templates/craving.example.md`, copy `templates/craving.md` to `bakery/bench/export-report/craving.md`, fill Problem, Who, Evidence, Expected result, Success and Out of scope, run `fsd check craving export-report`, state `bake` with the reason and stop; the user says "go, build it".

**Result:** a short Craving: the problem, who (analysts), the evidence (14 summaries a week, with its source), the expected result (a CSV with one command), `Worked if: no summary is copied by hand 4 weeks after the release`, what is out, and the user's verdict.

## Troubleshooting

**Error:** the Craving is long and hard to follow.
**Cause:** behavior, inputs or edge cases were written here.
**Solution:** keep only the problem, who, the evidence, the result, the success and what is out; behavior belongs to the Flavor (`fsd-flavor`).

**Error:** `evidence: no number and source`.
**Cause:** an Evidence line is an opinion, or the number has no origin.
**Solution:** add the number and `source: <where it came from>`; with no number, write `Unmeasured - <what people said instead>`.

**Error:** `## Success: Worked if has no number`.
**Cause:** the outcome is a wish ("analysts are happier").
**Solution:** name it in the problem's unit with a number and a date; when it cannot be measured, name an observable proxy.

**Error:** the user asks to also write the Flavor or to move the donut folder.
**Cause:** that is another stage, or the CLI's job.
**Solution:** finish the Craving only; the Flavor is `fsd-flavor`, and folders move only through `fsd donut`.
