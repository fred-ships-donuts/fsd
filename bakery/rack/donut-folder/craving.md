# Craving (PRD): donut-folder

- Stage: Craving
- Owner: PM
- Size limit: 40 lines (body, without this header block)
- Source: none (start of the chain)

**Verdict**: build - one folder per donut from the first step, with discard and per-donut decisions, which fixing archive alone does not give - user: "build, recusando o donut-discard" - sha: 59b1622b6270

## Problem

A delivery lives in two places joined only by its slug: Craving, Flavor and Rise in `bakery/kitchen/<donut>/`, and Prep, Frys, proofs and Taste in `bakery/bench/<donut>/`, which only exists after the Rise. Until then the donut is invisible to `fsd donut`, a cancelled one has no way out but `rm`, and archiving leaves the Kitchen half behind. Its decisions go to one project-wide file, mixed with every other delivery's.

## Who

The author driving a delivery, and the agent that runs the chain for them.

## Evidence

- 1 of 1 archived donut (`expediter`) left `bakery/kitchen/expediter/` behind after `fsd donut archive` - source: this session, 2026-12-23
- 1 of 2 donuts with files in the Kitchen (`donut-discard`) does not appear in `fsd donut list` - source: `fsd donut list --all`, 2026-12-23
- 3 of 3 cancelled deliveries were removed with `rm` by hand (`update-from-github`, `gmt3-clock`, `signed-approval`) - source: `bakery/kitchen/donut-discard/craving.md` and this session
- 3 of 3 entries of `bakery/kitchen/decisions.md` (AD-001 to AD-003) concern a single donut - source: `bakery/kitchen/decisions.md`
- 6 Fry files sit at the root of the `expediter` folder, among its documents - source: `bakery/fridge/expediter/`

## Expected result

A delivery is one folder from its first step to the fridge: `fsd donut new` starts it, every stage document, its own decisions and its Frys live in it, every `fsd donut` command sees it at every stage, and it is discarded or archived whole. The Kitchen keeps only what holds for the whole project.

## Success

Worked if: the next 3 deliveries after the release each live in a single folder from Craving to fridge, with 0 files left in `bakery/kitchen/<donut>/` and 0 donut folders removed with `rm`, within 2 months.

## Out of scope

Changing what each stage document contains. Undo or a trash for discarded donuts. Moving a donut back from the rack.
