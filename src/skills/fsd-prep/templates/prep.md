# Prep (PLAN)

- Stage: Prep
- Owner: Architect
- Size limit: 60 lines (body, without this header block)
- Source: <path>#<anchor> — <what it says, one line>

Source points to the Rise risks: `rise.md#risks`. A generic link such as "see SPEC" is not allowed: always a path plus an anchor.
An empty section is written `None`; never delete a heading.
When the user approves, run `fsd approve prep <donut> --user "<their words>"`: it writes the `**Approved**` line with the sha of the file under the title. Never write the line by hand, and never run it without the user's words.

## Delivery order

One heading per delivery item, `### 1 <title>`, numbered. Each item is one outcome someone can watch, never a layer. Its first line is `Closes: A<n>, A<n>`: the Flavor items it delivers; every Flavor item is closed by some item. Then one line. Each task links to one of them.

### 1 <title>

Closes: A1
One line.

## Proofs

How each Flavor acceptance item is proved; `fsd check taste <donut>` runs it. One `Run <name>:` line per test command (it must print each test's name), then one line per proof: `A<n>: run <name> | <words a passing test prints>`, or a lone command between backticks that passes with exit 0. Every `### A<n>` of the Flavor needs at least one. Name each test after its item so the run prints the id. One `Build:` line names the project's whole build, type check, lint and full test suite, each command between backticks and separated by `;` (`fsd check taste` runs them too), or `Build: none - <why>`.

Run unit: `<command>`
Build: `<build>`; `<type check>`; `<lint>`; `<whole test suite>`

A1: run unit | <pass marker> A1 <test name>

## Files touched

`path` — what changes.

## Out of scope

What this plan does not touch.
