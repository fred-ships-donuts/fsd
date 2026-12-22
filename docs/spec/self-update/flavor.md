# CLI self-update

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

"Update" here means updating the **CLI itself**. Updating the skills is the wizard's `Install` and `fsd update skill` (5.3).

There are two triggers:

- **`fsd update`** (5.2): updates the CLI when the user asks, always.
- **`fsd init`**: updates the CLI automatically before opening the menu, if `autoUpdate` is on. To not update when using `fsd init`, the user turns `autoUpdate` off (step 4 of the wizard, 8.2).

Common rules:

- `autoUpdate: true | false` and `updateSkills: true | false` live in the configuration (8.2). Defaults suggested in step 4: `autoUpdate` on and `updateSkills` off.
- The CLI queries the npm registry for the latest published version of itself. If there is a version higher than the installed one, it updates.
- In auto-update (`fsd init`), the query is limited: short timeout (2 s), at most once every 24 h (the time of the last check lives in the configuration), and any network failure is silently ignored. It never blocks or breaks the wizard. The check time (`lastUpdateCheck`) **is not written right away**: `fsd init` keeps it in memory and writes it in the Register phase together with `config.json`, if the user confirms Install, or immediately only if `config.json` already exists. This way `fsd init` never creates a file on opening (4.2); if the user confirms nothing on a first run, the next one queries npm again. In an explicit `fsd update` there is no 24 h limit, and a network failure is reported with exit 1.
- It only updates when the CLI is installed globally (`npm i -g`). When run via `npx`, it does nothing, because `npx -p fred-ships-donuts@latest fsd` already brings the new version.
- With `autoUpdate` off, `fsd init` does not query the registry. `fsd -v`, `fsd -h` and `fsd update skill` never query it.
- After updating in `fsd init`, the current run continues with the old version and warns that the new one applies from the next run.

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | fsd queries the network with `autoUpdate` off | A1 |

## External behavior

| Behavior | Verified by | Evidence |
| --- | --- | --- |
| the npm registry answers the latest version of a package at `https://registry.npmjs.org/<name>/latest` | doc | https://github.com/npm/registry/blob/main/docs/REGISTRY-API.md |

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

### A1 12.15 With `autoUpdate: false`, `fsd init` makes no network query; `fsd update` keeps updating the CLI.

WHILE `autoUpdate` is `false`, `fsd init` SHALL make no network query, and `fsd update` SHALL still update the CLI.

### A2 12.33 `fsd init` on opening, with `autoUpdate` on and the CLI installed globally, creates no file or directory.

WHEN `fsd init` opens with `autoUpdate` on and the CLI installed globally THEN it SHALL create no file or directory.
