---
name: fsd-flavor
description: Writes the Flavor (SPEC) of an fsd delivery from its template, owned by the PM and the Architect, giving the exact behavior with inputs, outputs, messages, edge cases and acceptance items, in at most 120 lines, reading only the Expected result of the Craving. Use when a Craving exists and the user asks for the Flavor, the spec, the behavior or the acceptance items. Do NOT use for the Craving (fsd-craving), the Rise (fsd-rise) or later stages, for editing the Craving, or for moving task folders by hand. Triggers on "flavor", "SPEC", "specify the behavior", "write the spec", "acceptance items".
license: Proprietary. See LICENSE
metadata:
  author: Frederico Jacobi
  version: 1.0.0-alpha.2
---

# fsd-flavor — Flavor (SPEC)

Writes the second document of a delivery. Stage: **Flavor** (SPEC). Owner: PM + Architect. Question it answers: what exact behavior: inputs, outputs, messages, edge cases?

## Instructions

### Step 1: Read only the input

Read ONLY the section `craving.md#expected-result`. Never the whole previous document and never `SPEC.md`.

**Expected result:** you know the expected result of the Craving, and nothing else was read.

### Step 2: Look at the example

Look at `templates/flavor.example.md` to see the expected size and tone.

**Expected result:** you know the shape of Behavior, Inputs, Outputs and messages, Edge cases and Acceptance.

### Step 3: Fill the template

Copy `templates/flavor.md` to `nook/kitchen/<slug>/flavor.md` (create the folder if it is missing; `<slug>` is the delivery slug, SPEC 4.5). Fill every heading (empty = `None`).

**Expected result:** `nook/kitchen/<slug>/flavor.md` with every heading filled and one `### A<n>` per acceptance item.

### Step 4: Write the Source

Write `Source: <path>#<anchor> — <one line>` exactly as in `templates/flavor.md`, here `craving.md#expected-result`. A generic link such as "see SPEC" is not allowed: always a path plus an anchor.

**Expected result:** a `Source` line with a path, an anchor and one line.

### Step 5: Check before finishing

- The line count is under 120, counted without the header block.
- The anchor in `Source` exists as a heading in the target file (`grep -n '^#' <file>`).
- Only this stage was written: no other stage of the chain, no edit to the Craving, no folder moved by hand.

**Expected result:** the three checks hold; otherwise go back to the step that failed.

## Examples

**User says:** "The Craving for export-report is done. Write the spec."

**Actions:** read only `craving.md#expected-result`, look at `templates/flavor.example.md`, copy `templates/flavor.md` to `nook/kitchen/export-report/flavor.md`, fill the command, its inputs, its messages with exit codes and the edge cases, write `### A1 Export writes a CSV file` and `### A2 Empty report is refused`, write `Source: craving.md#expected-result — the analyst gets the report as a CSV file with one command`.

**Result:** a Flavor of about 35 lines with two acceptance items the Tray and the Taste can point to.

## Troubleshooting

**Error:** the anchor in `Source` does not exist in `craving.md`.
**Cause:** the heading was renamed, or the anchor was typed by hand.
**Solution:** run `grep -n '^#' nook/kitchen/<slug>/craving.md` and use the slug of the real `## Expected result` heading.

**Error:** the Flavor goes over 120 lines.
**Cause:** implementation details or design choices were written here.
**Solution:** keep the observable behavior only; feasibility and risks belong to the Rise (`fsd-rise`).

**Error:** the expected result of the Craving is not enough to specify the behavior.
**Cause:** the Craving is short on detail.
**Solution:** ask the user; never read the whole Craving and never edit it.
