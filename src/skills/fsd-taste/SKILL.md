---
name: fsd-taste
description: Writes the Taste (QA REVIEW) of an fsd delivery from its template, owned by the QA, checking the real app against one Flavor acceptance item by running fsd check taste and then a Verifier sub-agent, in at most 50 lines under nook/bench. Use when the last Step is committed and the user asks to QA, taste or verify the delivery or check the acceptance. Do NOT use for the Steps (fsd-step) or other stages, for fixing the failures, for editing proofs.md or a previous document, or for moving task folders by hand. Triggers on "taste", "QA review", "verify the delivery", "check the acceptance", "QA the result".
license: Proprietary. See LICENSE
metadata:
  author: Frederico Jacobi
  version: 1.0.0-alpha.2
---

# fsd-taste — Taste (QA REVIEW)

Writes the last document of a delivery. Stage: **Taste** (QA REVIEW). Owner: QA. Question it answers: does the real app meet the acceptance criteria?

## Instructions

### Step 1: Read only the input

Read ONLY one Flavor acceptance item, `flavor.md#a<n>-<text-slug>`. Never the whole previous document and never `SPEC.md`.

**Expected result:** you know one acceptance item, and nothing else was read.

### Step 2: Look at the example

Look at `templates/taste.example.md` to see the expected size and tone.

**Expected result:** you know the shape of Result, Checked, Failures and Verifier.

### Step 3: Fill the template

Copy `templates/taste.md` to `nook/bench/<slug>/taste.md` (create the folder if it is missing; `<slug>` is the delivery slug, SPEC 4.5). Fill every heading (empty = `None`).

**Expected result:** `nook/bench/<slug>/taste.md` with every heading present.

### Step 4: Run fsd check taste

After the last Step is committed, run `fsd check taste <slug>` from the project root. It runs the Tray's `## Proofs` and writes `nook/bench/<slug>/proofs.md`. Exit 1 means `Result` is `fail`: copy each failing row to `Failures`. Never edit `proofs.md` by hand.

**Expected result:** `proofs.md` written at `HEAD`, and every failing row copied to `Failures`.

### Step 5: Dispatch the Verifier

Then dispatch a **Verifier**: a fresh sub-agent that did not write the code. Give it the Flavor, `proofs.md` and the diff of the delivery. It reads the diff against the Flavor, confirms each suspected major problem with one throwaway probe at `HEAD`, and reports only what a probe showed wrong. Confirmed findings go to `Failures`; the rest are notes under `Verifier`.

**Expected result:** confirmed findings in `Failures`, unconfirmed notes under `Verifier`.

### Step 6: Write the Source

Write `Source: <path>#<anchor> — <one line>` exactly as in `templates/taste.md`, here `flavor.md#a<n>-<text-slug>`. A generic link such as "see SPEC" is not allowed: always a path plus an anchor.

**Expected result:** a `Source` line with a path, an anchor and one line.

### Step 7: Check before finishing

- The line count is under 50, counted without the header block.
- `Checked` cites the `HEAD` of `proofs.md`, and `Result` is `pass` only when `fsd check taste` exited 0 and the Verifier confirmed nothing.
- The anchor in `Source` exists as a heading in the target file (`grep -n '^#' <file>`).
- Only this stage was written: no other stage of the chain, no edit to a previous document, no folder moved by hand.

**Expected result:** the four checks hold; otherwise go back to the step that failed.

## Examples

**User says:** "The steps of export-report are committed. QA it."

**Actions:** read only `flavor.md#a1-export-writes-a-csv-file`, look at `templates/taste.example.md`, copy `templates/taste.md` to `nook/bench/export-report/taste.md`, run `fsd check taste export-report` (exit 0, 2 pass), dispatch a Verifier with the Flavor, `proofs.md` and the diff, write `Source: flavor.md#a1-export-writes-a-csv-file — \`report export sales\` creates \`sales.csv\``.

**Result:** `Result: pass`, `Checked` citing the `HEAD` of `proofs.md`, `Failures: None`, and the Verifier's unconfirmed note under `Verifier`.

## Troubleshooting

**Error:** `fsd check taste` exits 1.
**Cause:** at least one proof of the Tray failed.
**Solution:** `Result` is `fail`; copy each failing row to `Failures`. Do not fix the code here and never edit `proofs.md`.

**Error:** the Verifier reports a problem it did not probe.
**Cause:** a suspicion read from the diff, not confirmed at `HEAD`.
**Solution:** it goes under `Verifier` as a note, not under `Failures`; only what a probe showed wrong is a failure.

**Error:** `Checked` cites a `HEAD` other than the one in `proofs.md`.
**Cause:** a commit landed after `fsd check taste` ran.
**Solution:** run `fsd check taste <slug>` again and cite the new `HEAD`.
