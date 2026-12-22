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

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | a cancelled wizard changes `config.json` | A2 |
| N2 | an unreadable `config.json` stops the CLI | A3 |

## External behavior

None - the file is local and read with Node's `fs`.

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

### A1 The Install confirmation writes the preferences

WHEN the user confirms the summary of the Install flow THEN fsd SHALL write `~/.fsd/config.json` with `schema`, `theme`, `autoUpdate`, `updateSkills` and `lastUpdateCheck`, and SHALL NOT persist the scope or the skill selection.

### A2 Cancelling and Remove write nothing

IF the user cancels the wizard or runs the Remove flow THEN fsd SHALL NOT write `config.json`.

### A3 A bad file falls back to the defaults

IF `config.json` is missing, unreadable or has an unknown `schema` THEN the CLI SHALL use the defaults with no error and SHALL overwrite the file on the next confirmation.

### A4 The saved values apply when the CLI opens

WHEN the CLI opens THEN it SHALL apply the saved theme to the header and the menu and SHALL preselect the Updates and Theme steps with the saved values.

### A5 No config.json in the project

The CLI SHALL NOT create a `config.json` in the project scope.
