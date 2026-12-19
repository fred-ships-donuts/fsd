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
- Does not change `config.json`.
- The removal follows the phases of 6.9: Verify; Prepare (journal); Apply (moves the registered folder and our link to the backup area); Register (removes the entries from `installed.json`); Finish (deletes the backup). A failure before Register puts everything back.

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Acceptance

### A1 12.9 `Uninstall` removes only the chosen skills and their entries in the registry.
