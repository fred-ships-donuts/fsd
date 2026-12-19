# Tray (PLAN)

- Stage: Tray
- Owner: Architect
- Size limit: 60 lines (body, without this header block)
- Source: <path>#<anchor> — <what it says, one line>

Source points to the Rise risks: `rise.md#risks`. A generic link such as "see SPEC" is not allowed: always a path plus an anchor.
An empty section is written `None`; never delete a heading.

## Delivery order

One heading per delivery item, `### 1 <title>`, numbered, with one line below it. Each Step links to one of them.

### 1 <title>

One line.

## Proofs

How each Flavor acceptance item is proved; `fsd check taste <task>` runs it. One `Run <name>:` line per test command (it must print each test's name), then one line per proof: `A<n>: run <name> | <words a passing test prints>`, or a lone command between backticks that passes with exit 0. Every `### A<n>` of the Flavor needs at least one. Name each test after its item so the run prints the id.

Run unit: `<command>`

A1: run unit | <pass marker> A1 <test name>

## Files touched

`path` — what changes.

## Out of scope

What this plan does not touch.
