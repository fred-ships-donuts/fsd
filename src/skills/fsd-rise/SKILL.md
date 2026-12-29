---
name: fsd-rise
description: Writes the Rise (TECH REVIEW) of an fsd delivery from its template, owned by the Architect, judging whether the approved Flavor is feasible, with its risks, the mechanism that prevents each Must never harm, the one-way doors and how they land, the discarded alternatives and a cold read by a fresh sub-agent with every finding resolved, checked by fsd check rise. Use when an approved Flavor exists and the user asks for the Rise, a tech review, feasibility, risks or the design. Do NOT use for the Flavor (fsd-flavor), the Prep (fsd-prep) or other stages, for editing the Flavor, or for moving donut folders by hand. Triggers on "rise", "tech review", "is it feasible", "risks", "discarded alternatives", "one-way door".
license: Proprietary. See LICENSE
metadata:
  author: Frederico Jacobi
  version: 1.0.0-alpha.7
---

# fsd-rise — Rise (TECH REVIEW)

Writes the third document of a delivery. Stage: **Rise** (TECH REVIEW). Owner: Architect. Question it answers: is the specified behavior feasible, what prevents each harm the Flavor forbids, which decisions cannot be undone, and what are the risks and the discarded alternatives? The Rise rests on an approved Flavor.

## Instructions

### Step 1: Read only the input

Read ONLY the sections `flavor.md#acceptance` and `flavor.md#must-never`, and the code those items touch. Never the whole previous document and never `SPEC.md`.

**Expected result:** you know the acceptance items and the harms, and nothing else of the Flavor was read.

### Step 2: Look at the example

Look at `templates/rise.example.md` to see the expected size and tone.

**Expected result:** you know the shape of Feasible, Risks, Must never, Landing, Discarded alternatives, Cold read and Open questions.

### Step 3: Fill the template

Copy `templates/rise.md` to `bakery/bench/<donut>/rise.md`, next to its Flavor (`<donut>` is the delivery slug; never create the folder by hand). Fill every heading (empty = `None - <why>`). When `rise.md` is already there, work on it: never copy the template over it.

- `## Feasible` starts with `Yes`, `Yes with changes` or `No`.
- `## Risks` ends with a security pass. For each of these the change touches, one risk and how it is contained: untrusted input (a file, an argument, a network reply) reaching a shell command, a path or a parser; a secret or a token in output, logs or files; a write or a delete outside the project or the user's folder; a new dependency or a download; a permission or an access check. When it touches none, write `- Security: none - <why>`.
- `## Must never` has one row per `N<n>` of the Flavor: the guard, constraint, transaction or decision that prevents the harm, and where it lives. A harm you cannot prevent goes back to the user as a question, never as an empty row.
- `## Landing` names each decision that cannot be undone once shipped (a data format, a public name, a schema, a file layout others read), why, and how it lands. A decision the whole project must follow, not only this delivery, ends its Decision cell with `(project)`.

**Expected result:** `bakery/bench/<donut>/rise.md` with every heading filled and a mechanism per `N<n>`.

### Step 4: Write the Source

Write `Source: <path>#<anchor> — <one line>` exactly as in `templates/rise.md`, here `flavor.md#acceptance`. A generic link such as "see SPEC" is not allowed: always a path plus an anchor.

**Expected result:** a `Source` line with a path, an anchor and one line.

### Step 5: Dispatch the cold read

Dispatch one fresh sub-agent that never saw the chat. Give it the Flavor, the Rise and read-only access to the project, never the conversation or your notes. Its brief: paraphrase what this builds and how the code works today; then report, with evidence (`file:line`, or the document and its heading), what contradicts the code or cites something that is not there, a failure nothing handles (a Must never whose mechanism would not prevent it included), and a decision left to whoever writes the code. Major problems only; it fixes nothing.

Write each finding as a row of `## Cold read` and resolve it in the same pass: `fixed - <what changed>`, `contested - <the file that shows it is wrong>` (wanting to contest is not evidence), or `escalated - user: "<their words>"` for scope or behavior only the user decides. A fix that changes the Flavor goes to the user, and the Flavor is approved again with its own skill (`fsd-flavor`). With no finding, write `None - <what the reader probed>`; with no sub-agent, `not run - <why>`. One reader per Rise: never dispatch a second one.

**Expected result:** every row of `## Cold read` resolved, or `None - …`, or `not run - …`.

### Step 6: Run fsd check rise

Run `fsd check rise <donut>` from the project root. Fix every problem it prints and run it again until it prints `rise check: ok`. A Flavor that is not approved stops it: go back to the Flavor (`fsd-flavor`).

**Expected result:** `rise check: ok`, and the anchor in `Source` exists as a heading in the target file (`grep -n '^#' <file>`).

### Step 7: Present

Present the verdict, the mechanisms, the Landing and the escalations together, once. Only this stage was written: no other stage of the chain, no edit to the Flavor without the user, no folder moved by hand.

**Expected result:** the user has the Rise and every escalation in one message.

### Step 8: Record the accepted decisions

When the user accepts the Rise, run `fsd approve rise <donut>`: it writes the `**Approved**` line with the sha of the file; never write that line by hand. Approve only after the yes of the user, or when they clearly asked you to go on alone in this donut; "go on" or "continue" is not that. The takeout asks the user in both cases.

Then append each `## Landing` row to the donut's own `bakery/bench/<donut>/decisions.md` (create it if it is missing) as its next number, three figures from `AD-001`:

```
## AD-<NNN> <the decision, short>

- Date: <YYYY-MM-DD>
- Decision: <the literal shape, as in the Landing>
- Why: <why it is one-way>
- Donut: <donut>/rise.md#landing
```

A row marked `(project)` is also appended, only when the user accepts it as a project decision, to `bakery/kitchen/decisions.md` (create it if it is missing) with the next number of that file, and its entry in the donut's `decisions.md` gains the line `- Project: AD-<NNN>` with that number. `Donut:` names the donut by its slug, wherever its folder is. Never edit or remove an entry. A decision that changes an earlier one is a new entry with `- Replaces: AD-<NNN>`. A Landing of `None - <why>` adds nothing.

**Expected result:** every Landing decision the user accepted is an `AD-<NNN>` entry of the donut's `decisions.md`, each accepted `(project)` decision is also one of `bakery/kitchen/decisions.md`, and the earlier entries are unchanged; `fsd check rise <donut> --approved` prints `rise check: ok`.

`fsd approve rise` ends with `next: call the skill fsd-prep`: call it with the donut and go on there, unless the user asked for this stage alone.

## Examples

**User says:** "Review the export-report spec: is it feasible?"

**Actions:** read only `flavor.md#acceptance` and `flavor.md#must-never`, look at `templates/rise.example.md`, copy `templates/rise.md` to `bakery/bench/export-report/rise.md`, answer `Yes with changes`, list the risks (commas and quotes in values, a large report in memory), write the mechanism of N1 (the row count is read before the file is opened), the Landing (the CSV column order), the discarded alternative (print to stdout), dispatch the cold read (it finds that `--out` to a missing folder is handled by nobody; escalated to the user), write `Source: flavor.md#acceptance — two acceptance items: the CSV is written, an empty report is refused`, run `fsd check rise export-report`.

**Result:** a short Rise, `rise check: ok`, whose `## Risks` the Prep reads next.

## Troubleshooting

**Error:** the behavior in the Flavor is not feasible as written.
**Cause:** the spec asks for something the code or the platform cannot do.
**Solution:** write `No` or `Yes with changes` under Feasible with the reason; never edit the Flavor.

**Error:** `N<k>: no mechanism`.
**Cause:** a harm of the Flavor has no row, or its row is empty or still the template's placeholder.
**Solution:** name what prevents it and where it lives; if nothing can, ask the user and write their answer under `## Cold read` as an escalation.

**Error:** `cold read "<finding>": open`.
**Cause:** a finding has no resolution, or one not in the three forms.
**Solution:** write `fixed - …`, `contested - <file>` or `escalated - user: "…"`; never delete the row.

**Error:** the Rise turns into a delivery plan with files and order.
**Cause:** the Prep's job was done here.
**Solution:** keep feasibility, risks, mechanisms and alternatives; order and files belong to the Prep (`fsd-prep`).

**Error:** the anchor in `Source` does not exist in `flavor.md`.
**Cause:** the heading was renamed, or the anchor was typed by hand.
**Solution:** run `grep -n '^#' bakery/bench/<donut>/flavor.md` and use the slug of the real `## Acceptance` heading.
