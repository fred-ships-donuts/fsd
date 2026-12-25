# Craving (PRD): donut-discard

- Stage: Craving
- Owner: PM
- Size limit: 40 lines (body, without this header block)
- Source: none (start of the chain)

**Verdict**: do not build - absorbed by donut-folder, which brings fsd donut discard - user: "build, recusando o donut-discard" - sha: 87d5067b370e

## Problem

A delivery that is cancelled has no way out through the CLI. `fsd donut` creates, lists, takes out and archives, but nothing discards, so the author or the agent deletes the folder with `rm`, which the skills forbid ("never move donut folders by hand") and which can hit the wrong path with nothing to confirm it.

## Who

The author cancelling a delivery, and the agent that runs the chain for them.

## Evidence

- 2 of 2 cancelled deliveries on 2026-12-22 (`update-from-github`, `gmt3-clock`) were deleted with `rm -r` by hand - source: this session
- 0 discard commands among the 4 of `fsd donut` (`new`, `list`, `takeout`, `archive`) - source: `fsd donut --help` on 2026-12-22

## Expected result

A cancelled donut, in the Kitchen or on the bench, is removed by one `fsd donut` command, after a confirmation, and nothing outside its own folder is touched.

## Success

None - declined

## Out of scope

Undo or a trash for discarded donuts. Discarding a donut already in `rack` or `fridge`. Closing the linked GitHub issue.
