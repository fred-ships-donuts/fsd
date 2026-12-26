# Wizard Uninstall flow

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

### 6.8 Uninstall flow

| # | Step | Content | Note |
|---|---|---|---|
| 1 | Scope | Global or local | |
| 2 | Skills | Skills listed in the scope's `installed.json`, with version and state (`missing` included) | Reads only the registry; nothing is discovered in `.fsd/skills/`. Individual choice or `Select all`. |
| 3 | Summary | Skills to delete + confirm | Last step. On confirm, it deletes. |

- Removes the registered folder (`path` field) and the registry entry. `missing` skill: only clears the entry.
- Never deletes folders the user created by other means; only what is in the registry.
- If the scope has no registered skill, shows `nothing installed` and goes back to the menu.
- With the last skill, removes the rule `.claude/rules/versioning.md`, unless the user wrote or edited it (`docs/spec/state/flavor.md`).
- Does not change `config.json`.
- The removal follows the phases of 6.9: Verify; Prepare (journal); Apply (moves the registered folder and our link to the backup area); Register (removes the entries from `installed.json`); Finish (deletes the backup). A failure before Register puts everything back.

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | `Uninstall` removes a skill the user did not choose | A1 |

## External behavior

None - the flow removes local folders, links and registry entries only.

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

### A1 12.9 `Uninstall` removes only the chosen skills and their entries in the registry.

WHEN the user confirms `Uninstall` THEN fsd SHALL remove only the chosen skills and their entries in the registry.
