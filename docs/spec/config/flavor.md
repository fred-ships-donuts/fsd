# Persisted configuration

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

### 8.2 Persisted configuration

The wizard preferences live in `~/.fsd/config.json`. It is a user configuration: **there is no `config.json` in the project scope**.

```json
{
  "schema": 1,
  "theme": "donut",
  "autoUpdate": true,
  "updateSkills": false,
  "lastUpdateCheck": "2026-10-31T12:00:00.000Z"
}
```

- Scope and skill selection are **not** persisted; only theme, `autoUpdate` and `updateSkills` (plus `lastUpdateCheck`).
- The file is read when the CLI opens: the saved theme already applies to the header and the menu, and the Updates and Theme steps come preselected with the saved values.
- It is written only when the user confirms the summary of the Install flow, together with the install. Cancelling and the Remove flow write nothing.
- Missing file, unreadable file or unknown `schema`: the CLI uses the defaults, without an error, and overwrites it on the next confirmation.

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Acceptance

None
