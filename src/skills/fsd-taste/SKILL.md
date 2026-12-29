---
name: fsd-taste
description: Writes the Taste (QA REVIEW) of an fsd delivery from its template, owned by the QA, checking the real app against one Flavor acceptance item by running fsd check taste and then a Verifier sub-agent, closing each finding and passing fsd check takeout under bakery/bench. Use when the last task is done and the user asks to QA, taste or verify the delivery or check the acceptance, or to pass a Taste or a proof that fails. Do NOT use for the tasks (fsd-fry) or other stages, for editing proofs.md or a previous document, or for moving donut folders by hand. Triggers on "taste", "QA review", "verify the delivery", "check the acceptance", "QA the result", "write it as passed", "proofs.md".
license: Proprietary. See LICENSE
metadata:
  author: Frederico Jacobi
  version: 1.0.0-alpha.7
---

# fsd-taste — Taste (QA REVIEW)

Writes the last document of a delivery. Stage: **Taste** (QA REVIEW). Owner: QA. Question it answers: does the real app meet the acceptance criteria?

## Instructions

### Step 1: Read only the input

Read ONLY one Flavor acceptance item, `flavor.md#a<n>-<text-slug>`. Never the whole previous document and never `SPEC.md`.

**Expected result:** you know one acceptance item, and nothing else was read.

### Step 2: Look at the example

Look at `templates/taste.example.md` to see the expected size and tone.

**Expected result:** you know the shape of Result, Checked, Findings and Verifier.

### Step 3: Fill the template

Copy `templates/taste.md` to `bakery/bench/<donut>/taste.md` (`<donut>` is the delivery slug; never create the folder by hand). Fill every heading (empty = `None`). When `taste.md` is already there, work on it: never copy the template over it.

**Expected result:** `bakery/bench/<donut>/taste.md` with every heading present.

### Step 4: Run fsd check taste

After the last task is `done`, run `fsd check taste <donut>` from the project root. It runs the Prep's `## Proofs` and writes `bakery/bench/<donut>/proofs.md`. Exit 1 means `Result` is `fail`: the failing rows go back to the tasks to be fixed, and this step runs again. Never edit `proofs.md` by hand and never copy its rows.

A red row is never a pass, however small it looks to the user, and quoting their words does not make it one: the Flavor they approved promises that item, and `fsd check takeout` refuses the donut anyway. Keep `Result` as `fail` and offer the two ways out: fix the cause (`fsd-fry`), or change the item in the Flavor and approve it again (`fsd-flavor`).

**Expected result:** `proofs.md` written for the code as it is now, green.

### Step 5: Dispatch the Verifier

Then dispatch a **Verifier**: a fresh sub-agent that did not write the code. Give it the Flavor, `proofs.md` and the files of the Prep's `## Files touched`. It reads those files against the Flavor, confirms each suspected major problem with one throwaway probe on the code of `proofs.md`, and reports only what a probe showed wrong. Each confirmed finding is a row of `## Findings` (`| Finding | Probe | Fix | Closed |`); the rest are notes under `Verifier`. With nothing confirmed, write `None - <the probes run>`. One Verifier runs per delivery: never dispatch a second one.

**Expected result:** confirmed findings in `## Findings`, unconfirmed notes under `Verifier`.

### Step 6: Close the findings

Each finding is fixed with the smallest change that makes its probe right, the probe becomes a test named after its item, and `Closed` gets `fixed - <the name of that test>`, such as `fixed - A2 empty report is refused`; or the user takes it as it is, and `Closed` gets `accepted - <why>`. After each fix run `fsd check fry <donut>`, so no test got weaker on the way. Then run `fsd check taste <donut>` again over the fixes: that proves them, not a second Verifier.

**Expected result:** every `Closed` filled, and `proofs.md` green for the code with the fixes.

### Step 7: Write the Source

Write `Source: <path>#<anchor> — <one line>` exactly as in `templates/taste.md`, here `flavor.md#a<n>-<text-slug>`. A generic link such as "see SPEC" is not allowed: always a path plus an anchor.

**Expected result:** a `Source` line with a path, an anchor and one line.

### Step 8: Run fsd check takeout

Run `fsd check takeout <donut>` from the project root. Fix every problem it prints and run it again until it prints `takeout check: ok`: that closes the Taste, and a later edit of `taste.md` opens it again. Only then report the delivery done and ask the user to confirm the takeout, each time, even when they told you to go on alone to the end; only after their yes, run `fsd donut takeout <donut> --yes`.

In that report and in the question, say what happened and what will happen, not the command or the skill you used: the user follows the delivery, and those names tell them nothing about it. "Everything you approved was checked and works. Can I close the delivery? The donut moves to the finished ones." The same holds when you stop before the end: say what is left to check and what stopped you. When something stops you, ask the user for a decision in plain words, and never send them to type a command: the work is yours, and they only decide.

**Expected result:** `takeout check: ok`.

### Step 9: Check before finishing

- `Checked` cites the `Code` of `proofs.md`, and `Result` is `pass` only when `fsd check takeout` printed `takeout check: ok`.
- The anchor in `Source` exists as a heading in the target file (`grep -n '^#' <file>`).
- Only this stage was written: no other stage of the chain, no edit to a previous document, no folder moved by hand.

**Expected result:** the three checks hold; otherwise go back to the step that failed.

## Examples

**User says:** "The tasks of export-report are done. QA it."

**Actions:** read only `flavor.md#a1-export-writes-a-csv-file`, look at `templates/taste.example.md`, copy `templates/taste.md` to `bakery/bench/export-report/taste.md`, run `fsd check taste export-report` (exit 0, 2 pass), dispatch a Verifier with the Flavor, `proofs.md` and the files of the Prep (it confirms nothing), write `None - probed …` under `## Findings`, run `fsd check takeout export-report`, write `Source: flavor.md#a1-export-writes-a-csv-file — \`report export sales\` creates \`sales.csv\``.

**Result:** `Result: pass`, `Checked` citing the `Code` of `proofs.md`, `## Findings` reading `None - probed …`, the Verifier's unconfirmed note under `Verifier`, and `takeout check: ok`.

## Troubleshooting

**Error:** `fsd check taste` exits 1.
**Cause:** at least one proof of the Prep failed.
**Solution:** the failing rows go back to the tasks (`fsd-fry`) to be fixed; then run `fsd check taste` again. Never edit `proofs.md`.

**Error:** the Verifier reports a problem it did not probe.
**Cause:** a suspicion read from the code, not confirmed by a probe.
**Solution:** it goes under `Verifier` as a note, not under `## Findings`; only what a probe showed wrong is a finding.

**Error:** `fsd check takeout` prints `proofs.md: the code changed after the proofs`.
**Cause:** a file of the code changed after `fsd check taste` ran.
**Solution:** run `fsd check taste <donut>` again, then `fsd check takeout <donut>`.

**Error:** `fsd check takeout` prints `taste.md: it does not cite the Code of proofs.md`.
**Cause:** the code changed and the proofs ran again after `Checked` was written.
**Solution:** go over what changed, then write `Checked` again with the `Code` that `proofs.md` has now.
