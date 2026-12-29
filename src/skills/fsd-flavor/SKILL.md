---
name: fsd-flavor
description: Writes the Flavor (SPEC) of an fsd delivery from its template, owned by the PM and the Architect, asking every gray area first and then giving the exact behavior, inputs, outputs and messages, what must never happen, the external behavior relied on, the user's answers verbatim and EARS acceptance items, checked by fsd check flavor and approved by the user. Use when a Craving exists and the user asks for the Flavor, the spec, the behavior or the acceptance items. Do NOT use for the Craving (fsd-craving), the Rise (fsd-rise) or later stages, for editing the Craving, or for moving donut folders by hand. Triggers on "flavor", "SPEC", "specify the behavior", "write the spec", "acceptance items".
license: Proprietary. See LICENSE
metadata:
  author: Frederico Jacobi
  version: 1.0.0-alpha.6
---

# fsd-flavor — Flavor (SPEC)

Writes the second document of a delivery. Stage: **Flavor** (SPEC). Owner: PM + Architect. Question it answers: what exact behavior: inputs, outputs, messages, what must never happen? The user approves the Flavor before any code is written, and whoever builds reads nothing else.

## Instructions

### Step 1: Read only the input

Read ONLY the section `craving.md#expected-result`. Never the whole previous document and never `SPEC.md`.

**Expected result:** you know the expected result of the Craving, and nothing else was read.

### Step 2: Ask every gray area

Look up in the code and the docs whatever they can tell you. Ask the user only what is theirs to decide (scope, product behavior, a trade-off) and could reasonably go more than one way, always with your recommendation. Ask once "what must never happen?", with your own list as the recommendation. Record each reply as soon as it comes: the user's exact words under `## Answers`, and the change it makes (an `A<n>`, an `N<n>`, an `Assumptions` row or out of scope). Only a delegation ("you decide") becomes an `Assumptions` row, `y - Q<n> delegated`.

**Expected result:** no product decision is left to the builder; every reply is quoted under `## Answers`.

### Step 3: Fill the template

Look at `templates/flavor.example.md` to see the expected size and tone. Copy `templates/flavor.md` to `bakery/bench/<donut>/flavor.md`, next to its Craving (`<donut>` is the delivery slug; never create the folder by hand). Fill every heading (empty = `None`): When `flavor.md` is already there, work on it: never copy the template over it.

- each acceptance item is `### A<n> <short title>`, and its first paragraph is one EARS criterion with `SHALL` and a concrete value (a message, an exit code, a bound). Edge cases are items too;
- each `## Must never` row names the `A<n>` whose test fails if it happens;
- each `## External behavior` row says how it is known; an `assumed` row is an open question marked `blocks`; a `doc` or `test` row cites the `path:line` you read (or the link), and puts each key or value it copies from there in backticks, exactly as written at that line (a `|` inside a cell is written `\|`): the gate opens the line and checks it. A link is not opened, so prefer the `path:line` of the copy in this project when there is one.

**Expected result:** `bakery/bench/<donut>/flavor.md` with every heading filled.

### Step 4: Write the Source

Write `Source: <path>#<anchor> — <one line>` exactly as in `templates/flavor.md`, here `craving.md#expected-result`. A generic link such as "see SPEC" is not allowed: always a path plus an anchor.

**Expected result:** a `Source` line with a path, an anchor and one line.

### Step 5: Run fsd check flavor

Run `fsd check flavor <donut>` from the project root. Fix every problem it prints and run it again until it prints `flavor check: ok`. Then read the Craving's expected result again, one sentence at a time: each lands on an item or an open question.

**Expected result:** `flavor check: ok`, and the anchor in `Source` exists as a heading in the target file (`grep -n '^#' <file>`).

### Step 6: Present and stop for approval

Present the Flavor: the open questions that block first, then the defaults you chose for the user to correct. Stop. Apply what the user changes and run Step 5 again. When the user approves, run `fsd approve flavor <donut>`: it writes the `**Approved**` line with the sha of the file; never write that line by hand. Any later edit to the Flavor needs the approval again. Approve only after the yes of the user, or when they clearly asked you to go on alone in this donut; "go on" or "continue" is not that. The takeout asks the user in both cases. Only this stage was written: no other stage of the chain, no edit to the Craving, no folder moved by hand.

The command ends with `next: call the skill fsd-rise`: call it with the donut and go on there, unless the user asked for this stage alone.

**Expected result:** the user's approval, written by `fsd approve flavor`; `fsd check flavor <donut> --approved` prints `flavor check: ok`.

## Examples

**User says:** "The Craving for export-report is done. Write the spec."

**Actions:** read only `craving.md#expected-result`; ask "is a report with only the header empty?" and "what if the file already exists? I recommend overwriting"; write the replies verbatim under `## Answers`; copy `templates/flavor.md` to `bakery/bench/export-report/flavor.md`, fill `### A1 Export writes a CSV file` and `### A2 Empty report is refused` with EARS criteria, `N1` tied to `A2`, `None` under External behavior; run `fsd check flavor export-report`; present and stop.

**Result:** a short Flavor, `flavor check: ok`, and after the user says "looks right, go ahead", `fsd approve flavor export-report` writes the line `**Approved**: 2026-12-20 - sha: <12 hex>` and `fsd-rise` is called.

## Troubleshooting

**Error:** `fsd check flavor` prints `A<n>: no SHALL in the criterion`.
**Cause:** the first paragraph under the item is a description, not a criterion.
**Solution:** rewrite it as one EARS line with `SHALL` and a concrete value; move examples to `- ` lines under it.

**Error:** `fsd check flavor` prints `external behavior: assumed with no blocks question`.
**Cause:** the Flavor relies on a third party nobody checked.
**Solution:** verify it (a sandbox call, a test, the vendor's doc) and say how, or add it to `**Open questions:**` marked `blocks` and wait.

**Error:** the user did not approve, but the work is urgent.
**Cause:** approval is the one stop for a human.
**Solution:** never run `fsd approve` before the user approves, and never write the line by hand; present again with the blocking questions first.

**Error:** the expected result of the Craving is not enough to specify the behavior.
**Cause:** the Craving is short on detail.
**Solution:** ask the user; never read the whole Craving and never edit it.

