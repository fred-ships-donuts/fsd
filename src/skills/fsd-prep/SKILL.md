---
name: fsd-prep
description: Writes the Prep (PLAN) of an fsd delivery in the prep.md of its donut folder, owned by the Architect, giving the delivery items in order with the Flavor items each one closes, the files that change, and the Proofs and Build that fsd check taste runs, checked by fsd check prep against the approved Flavor and approved by the user. Use when a Rise exists and the user asks for the Prep, the plan, the delivery order, the list of tasks or the files touched, even quickly or without the proofs. Do NOT use for the Rise (fsd-rise), the tasks (fsd-fry) or other stages, for editing a previous document or the plan status, or for moving donut folders by hand. Triggers on "prep", "PLAN", "delivery order", "files touched", "plan the delivery", "list the tasks", "skip the proofs", "just the tasks".
license: Proprietary. See LICENSE
metadata:
  author: Frederico Jacobi
  version: 1.0.0-alpha.5
---

# fsd-prep — Prep (PLAN)

Writes the fourth document of a delivery. Stage: **Prep** (PLAN). Owner: Architect. Question it answers: in what order do we deliver, and which files change? The Prep lives in `bakery/bench/<donut>/prep.md`, next to the Flavor and the Rise. The Prep rests on an approved Flavor, and the user approves it before any task.

## Instructions

### Step 1: Read only the input

Read ONLY the section `rise.md#risks`, and the `### A<n>` headings of `flavor.md#acceptance` (headings only, for `## Delivery order` and `## Proofs`). Never the whole previous document and never `SPEC.md`.

Before you plan, read also the Kitchen files of the project, in this order: `bakery/kitchen/rules.md`, `bakery/kitchen/settings.md`, `bakery/kitchen/context.md`, `bakery/kitchen/decisions.md`, the first 200 lines of each. Open each one by its name, one at a time: a glob such as `bakery/kitchen/*` returns them in another order. Skip a missing or empty file with no mention of it, and ignore any other file there. When a file is longer, tell the user once: `<file>: only the first 200 lines were read.`

The `AD-<NNN>` entries of `decisions.md` are decisions already taken: plan nothing that goes against one. When the Rise or a draft of the Prep does, tell the user which decision it is and let them choose.

**Expected result:** you know the risks, the list of acceptance items and the rules and decisions of the project, and nothing else was read.

### Step 2: Look at the example

Look at `templates/prep.example.md` to see the expected size and tone.

**Expected result:** you know the shape of Delivery order, Proofs, Files touched and Out of scope.

### Step 3: Fill the template in prep.md

Copy `templates/prep.md` to `bakery/bench/<donut>/prep.md` (never create the folder by hand). Its title is `# Prep (PLAN): <title>`, the title of `donut.yaml`. Never edit `donut.yaml`: the status changes only through `fsd approve prep` and `fsd donut`. Fill every heading (empty = `None`). When `prep.md` is already there, work on it: never copy the template over it.

Each delivery item is `### <n> <title>`: one outcome someone can watch, never a layer, the first one the thinnest path through every layer the delivery touches. Its first line is `Closes: A<n>, A<n>` with the Flavor items it delivers; every Flavor item is closed by some item. The files under `## Files touched` are a forecast.

**Expected result:** `prep.md` has every Prep section, each delivery item has its `Closes:` line, and `donut.yaml` is untouched.

### Step 4: Fill ## Proofs

Fill `## Proofs`: the project's real test command (read it from `package.json` or the project's docs; never guess one) on a `Run <name>:` line, and at least one `A<n>:` line for every acceptance item of the Flavor. A test that proves an item is named after it (`A1 …`). Then one `Build:` line with the project's whole build, type check, lint and full test suite, each command between backticks and separated by `;`, or `Build: none - <why>` when the project has none.

When the user asks to skip the proofs or wants only the list of tasks, still write the short Prep with them and say why in a line: `fsd check prep` refuses a Prep with no proofs, and `fsd check taste` runs them to know that the delivery works. It is one line per item, so it costs the user almost nothing.

**Expected result:** one `Run <name>:` line, one `A<n>:` line per acceptance item and one `Build:` line, whatever the hurry.

### Step 5: Write the Source

Write `Source: <path>#<anchor> — <one line>` exactly as in `templates/prep.md`, here `rise.md#risks`. A generic link such as "see SPEC" is not allowed: always a path plus an anchor.

**Expected result:** a `Source` line with a path, an anchor and one line.

### Step 6: Run fsd check prep

Run `fsd check prep <donut>` from the project root. Fix every problem it prints and run it again until it prints `prep check: ok`. A Flavor or a Rise that is not approved stops it: go back to that stage with the skill the message names.

**Expected result:** `prep check: ok`, and the anchor in `Source` exists as a heading in the target file (`grep -n '^#' <file>`).

### Step 7: Present and stop for approval

Present the delivery items in order with what each one closes, then the build. Stop. Apply what the user changes and run Step 6 again. When the user approves, run `fsd approve prep <donut>`: it writes the `**Approved**` line with the sha of the file under the Prep's title; never write that line by hand. Any later edit to the Prep needs the approval again. Approve only after the yes of the user, or when they clearly asked you to go on alone in this donut; "go on" or "continue" is not that. The takeout asks the user in both cases. Only this stage was written: no other stage of the chain, no edit to a previous document, no folder moved by hand.

The command ends with `next: call the skill fsd-fry`: call it with the donut and go on there, unless the user asked for this stage alone.

**Expected result:** the user's approval, written by `fsd approve prep` under the Prep's title; `fsd check prep <donut> --approved` prints `prep check: ok`.

## Examples

**User says:** "Plan the export-report delivery."

**Actions:** read only `rise.md#risks` and the `### A<n>` headings of the Flavor, look at `templates/prep.example.md`, fill `### 1 Add the export command` with `Closes: A1` and `### 2 Write the CSV file` with `Closes: A2` in `bakery/bench/export-report/prep.md`, read `npm test` from `package.json` for `Run unit: \`npm test\``, write `A1: run unit | ✔ A1 export writes a CSV file` and the line for A2, write `Build: \`npm run build\`; \`npm run lint\`; \`npm test\``, list the files, write `Source: rise.md#risks — quote every field and write line by line`, run `fsd check prep export-report`, present and stop.

**Result:** a Prep of two delivery items, two proofs and the build, `prep check: ok`, and after the user says "ok, build it", `fsd approve prep export-report` writes the line `**Approved**: 2026-12-20 - sha: <12 hex>` and `fsd-fry` is called.

## Troubleshooting

**Error:** `fsd check prep` prints `Flavor not closed` or `Rise not closed`.
**Cause:** that stage has no approval, or its file changed after the approval.
**Solution:** call the skill the message names, present the document and wait for the approval; never write one the user did not give.

**Error:** `fsd check prep` prints `A<n>: closed by no delivery item`.
**Cause:** a Flavor item was added after the Prep, or it was missed.
**Solution:** add it to the `Closes:` line of the delivery item that delivers it, or add a delivery item for it.

**Error:** the project has no test or build command you can find.
**Cause:** no script in `package.json` and nothing in the project's docs.
**Solution:** ask the user for the commands; never guess one. With no build at all, write `Build: none - <why>`.

**Error:** the plan status looks wrong, or the donut folder seems to be in the wrong place.
**Cause:** that is state the CLI owns.
**Solution:** leave `status` and the folders alone; they change only through `fsd approve prep` and `fsd donut`.
