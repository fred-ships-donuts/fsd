---
name: fsd-rise
description: Writes the Rise (TECH REVIEW) of an fsd delivery from its template, owned by the Architect, judging whether the specified behavior is feasible, with its risks and discarded alternatives, in at most 60 lines, reading only the Acceptance of the Flavor. Use when a Flavor exists and the user asks for the Rise, a tech review, feasibility or risks. Do NOT use for the Flavor (fsd-flavor), the Tray (fsd-tray) or other stages, for editing the Flavor, or for moving task folders by hand. Triggers on "rise", "tech review", "is it feasible", "risks", "discarded alternatives".
license: Proprietary. See LICENSE
metadata:
  author: Frederico Jacobi
  version: 1.0.0-alpha.2
---

# fsd-rise — Rise (TECH REVIEW)

Writes the third document of a delivery. Stage: **Rise** (TECH REVIEW). Owner: Architect. Question it answers: is the specified behavior feasible, what are the risks and the discarded alternatives?

## Instructions

### Step 1: Read only the input

Read ONLY the section `flavor.md#acceptance`. Never the whole previous document and never `SPEC.md`.

**Expected result:** you know the acceptance items, and nothing else was read.

### Step 2: Look at the example

Look at `templates/rise.example.md` to see the expected size and tone.

**Expected result:** you know the shape of Feasible, Risks, Discarded alternatives and Open questions.

### Step 3: Fill the template

Copy `templates/rise.md` to `nook/kitchen/<slug>/rise.md` (create the folder if it is missing; `<slug>` is the delivery slug, SPEC 4.5). Fill every heading (empty = `None`).

**Expected result:** `nook/kitchen/<slug>/rise.md` with every heading filled.

### Step 4: Write the Source

Write `Source: <path>#<anchor> — <one line>` exactly as in `templates/rise.md`, here `flavor.md#acceptance`. A generic link such as "see SPEC" is not allowed: always a path plus an anchor.

**Expected result:** a `Source` line with a path, an anchor and one line.

### Step 5: Check before finishing

- The line count is under 60, counted without the header block.
- The anchor in `Source` exists as a heading in the target file (`grep -n '^#' <file>`).
- Only this stage was written: no other stage of the chain, no edit to the Flavor, no folder moved by hand.

**Expected result:** the three checks hold; otherwise go back to the step that failed.

## Examples

**User says:** "Review the export-report spec: is it feasible?"

**Actions:** read only `flavor.md#acceptance`, look at `templates/rise.example.md`, copy `templates/rise.md` to `nook/kitchen/export-report/rise.md`, answer Feasible, list the risks (commas and quotes in values, a large report in memory), the discarded alternative (print to stdout) and the open questions, write `Source: flavor.md#acceptance — two acceptance items: the CSV is written, an empty report is refused`.

**Result:** a Rise of about 20 lines whose `## Risks` the Tray reads next.

## Troubleshooting

**Error:** the behavior in the Flavor is not feasible as written.
**Cause:** the spec asks for something the code or the platform cannot do.
**Solution:** write `No` or `Yes with changes` under Feasible with the reason; never edit the Flavor.

**Error:** the Rise turns into a delivery plan with files and order.
**Cause:** the Tray's job was done here.
**Solution:** keep feasibility, risks and alternatives; order and files belong to the Tray (`fsd-tray`).

**Error:** the anchor in `Source` does not exist in `flavor.md`.
**Cause:** the heading was renamed, or the anchor was typed by hand.
**Solution:** run `grep -n '^#' nook/kitchen/<slug>/flavor.md` and use the slug of the real `## Acceptance` heading.
