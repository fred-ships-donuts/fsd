---
name: fsd-craving
description: Writes the Craving (PRD) of an fsd delivery from its template, owned by the PM, answering what problem, for whom, what result and what is out, in at most 40 lines under nook/kitchen. Use when the user brings a new delivery idea or asks for a Craving, a PRD, or the problem to solve. Do NOT use for the later stages of the chain (fsd-flavor and on), for editing a previous document, or for moving task folders by hand. Triggers on "craving", "PRD", "write the problem", "what problem are we solving", "new delivery idea".
license: Proprietary. See LICENSE
metadata:
  author: Frederico Jacobi
  version: 1.0.0-alpha.2
---

# fsd-craving — Craving (PRD)

Writes the first document of a delivery. Stage: **Craving** (PRD). Owner: PM. Question it answers: what problem, for whom, what result, what is out?

## Instructions

### Step 1: Read only the input

Read ONLY the user's request (nothing else). Never the whole previous document and never `SPEC.md`.

**Expected result:** you know the problem in the user's words, and nothing else was read.

### Step 2: Look at the example

Look at `templates/craving.example.md` to see the expected size and tone.

**Expected result:** you know how short each section is.

### Step 3: Fill the template

Copy `templates/craving.md` to `nook/kitchen/<slug>/craving.md` (create the folder if it is missing; `<slug>` is the delivery slug, SPEC 4.5). Fill every heading (empty = `None`). Keep the `Source` line as the template has it: none, the Craving starts the chain.

**Expected result:** `nook/kitchen/<slug>/craving.md` with every template heading filled.

### Step 4: Check before finishing

- The line count is under 40, counted without the header block.
- Every template heading is present.
- Only this stage was written: no other stage of the chain, no edit to a previous document, no folder moved by hand.

**Expected result:** the three checks hold; otherwise go back to Step 3.

## Examples

**User says:** "Analysts can't take the report to a spreadsheet. Let's start a delivery for that."

**Actions:** read only the request, look at `templates/craving.example.md`, copy `templates/craving.md` to `nook/kitchen/export-report/craving.md`, fill Problem, Who, Expected result and Out of scope, count the lines.

**Result:** a Craving of about 20 lines: the problem (no way to take the data to a spreadsheet), who (analysts), the expected result (a CSV with one command) and what is out (PDF, XLSX, scheduled exports).

## Troubleshooting

**Error:** the Craving goes over 40 lines.
**Cause:** behavior, inputs or edge cases were written here.
**Solution:** keep only the problem, who, the result and what is out; behavior belongs to the Flavor (`fsd-flavor`).

**Error:** a heading has nothing to say.
**Cause:** the request does not cover it.
**Solution:** write `None`; never delete the heading.

**Error:** the user asks to also write the Flavor or to move the task folder.
**Cause:** that is another stage, or the CLI's job.
**Solution:** finish the Craving only; the Flavor is `fsd-flavor`, and folders move only through `fsd task`.
