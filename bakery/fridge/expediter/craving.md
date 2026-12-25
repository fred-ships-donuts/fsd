# Craving (PRD): expediter

- Stage: Craving
- Owner: PM
- Size limit: 40 lines (body, without this header block)
- Source: none (start of the chain)

**Verdict**: build - the hash and --approved are the ground the expediter needs, and no workaround catches a stale approval - user: "build, pode seguir" - sha: 5c83830fbc9f

## Problem

Nothing knows where a delivery stands in the chain. Each stage skill writes its document and stops, and the author or the agent remembers the order and which gate comes next. A user approval is a line in the file that is not tied to the text approved: the document can change after it and every gate still passes.

## Who

The author driving a delivery, and the agent that runs the chain for them.

## Evidence

- 0 of 8 product skills conduct the chain; each stage skill only writes its own document - source: `src/skills/` on 2026-12-22
- 1 of 1 donuts in the Kitchen (`donut-discard`) stopped after `craving check: ok` with no Verdict, and nothing pointed to the next step - source: this session, 2026-12-22
- 0 of 7 `fsd check` commands tie an `**Approved**` line to the content approved; `fsd check flavor` does not require the approval at all - source: `src/cli/core/flavorCheck.ts:49`, `flavorCheck.test.ts:195`

## Expected result

One skill takes a delivery, finds its first broken stage from files and gates alone, runs the skill of that stage and stops at every decision of the user. An approval or verdict holds only for the exact text the user approved, and a script says whether it still holds.

## Success

Worked if: the next 3 deliveries after the release go from Craving to Takeout through the expediter with 0 stages skipped or run out of order, and 0 documents changed after approval that a gate let through, within 2 months.

## Out of scope

Running a stage without the user's decision. Archiving a donut. Tracking which earlier document a later one was built on (staleness across stages). The team flow of this repository.
