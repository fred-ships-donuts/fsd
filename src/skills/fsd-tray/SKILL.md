---
name: fsd-tray
description: Writes the Tray (PLAN) of an fsd delivery inside the plan.md that fsd task new created, owned by the Architect, giving the delivery order, the files that change and the Proofs that fsd check taste runs, in at most 60 lines, reading only the Risks of the Rise and the acceptance headings of the Flavor. Use when a Rise exists and the user asks for the Tray, the plan, the delivery order or the files touched. Do NOT use for the Rise (fsd-rise), the Steps (fsd-step) or other stages, for editing a previous document or the plan status, or for moving task folders by hand. Triggers on "tray", "PLAN", "delivery order", "files touched", "plan the delivery".
license: Proprietary. See LICENSE
metadata:
  author: Frederico Jacobi
  version: 1.0.0-alpha.2
---

# fsd-tray — Tray (PLAN)

Writes the fourth document of a delivery. Stage: **Tray** (PLAN). Owner: Architect. Question it answers: in what order do we deliver, and which files change? The `plan.md` already exists (created by `fsd task new`).

## Instructions

### Step 1: Read only the input

Read ONLY the section `rise.md#risks`, and the `### A<n>` headings of `flavor.md#acceptance` (headings only, for `## Proofs`). Never the whole previous document and never `SPEC.md`.

**Expected result:** you know the risks and the list of acceptance items, and nothing else was read.

### Step 2: Look at the example

Look at `templates/tray.example.md` to see the expected size and tone.

**Expected result:** you know the shape of Delivery order, Proofs, Files touched and Out of scope.

### Step 3: Fill the template inside plan.md

Fill the sections of `templates/tray.md` inside the existing `plan.md`. Keep the `# <title>` and the frontmatter that `fsd task new` created; never edit `status`. Fill every heading (empty = `None`).

**Expected result:** `plan.md` has every Tray section, with its title, frontmatter and status untouched.

### Step 4: Fill ## Proofs

Fill `## Proofs`: the project's real test command (read it from `package.json` or the project's docs; never guess one) on a `Run <name>:` line, and at least one `A<n>:` line for every acceptance item of the Flavor. A test that proves an item is named after it (`A1 …`).

**Expected result:** one `Run <name>:` line and one `A<n>:` line per acceptance item.

### Step 5: Write the Source

Write `Source: <path>#<anchor> — <one line>` exactly as in `templates/tray.md`, here `rise.md#risks`. A generic link such as "see SPEC" is not allowed: always a path plus an anchor.

**Expected result:** a `Source` line with a path, an anchor and one line.

### Step 6: Check before finishing

- The line count is under 60, counted without the header block.
- Every `### A<n>` of the Flavor has a line in `## Proofs`.
- The anchor in `Source` exists as a heading in the target file (`grep -n '^#' <file>`).
- Only this stage was written: no other stage of the chain, no edit to a previous document, no folder moved by hand.

**Expected result:** the four checks hold; otherwise go back to the step that failed.

## Examples

**User says:** "Plan the export-report delivery."

**Actions:** read only `rise.md#risks` and the `### A<n>` headings of the Flavor, look at `templates/tray.example.md`, fill the Tray sections in `nook/bench/export-report/plan.md`, read `npm test` from `package.json` for `Run unit: \`npm test\``, write `A1: run unit | ✔ A1 export writes a CSV file` and the line for A2, list `src/report/export.ts` and `src/report/index.ts` under Files touched, write `Source: rise.md#risks — quote every field and write line by line`.

**Result:** a Tray of two numbered deliveries, two proofs and two files, with the plan status unchanged.

## Troubleshooting

**Error:** the project has no test command you can find.
**Cause:** no `test` script in `package.json` and nothing in the project's docs.
**Solution:** ask the user for the command; never guess one.

**Error:** an acceptance item of the Flavor has no line in `## Proofs`.
**Cause:** an item was added to the Flavor after the Tray, or it was missed.
**Solution:** add an `A<n>:` line for it; `fsd check taste` fails an item with no proof.

**Error:** the plan status looks wrong, or the task folder seems to be in the wrong place.
**Cause:** that is state the CLI owns.
**Solution:** leave `status` and the folders alone; they change only through `fsd task` (`fsd-nook-tasks`).
