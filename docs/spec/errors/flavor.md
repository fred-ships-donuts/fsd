# Errors and exit codes

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

### 8.1 Errors and exit codes

| Situation | Message | Exit |
|---|---|---|
| `fsd init` with arguments | commander usage error | 1 |
| `fsd init` without a TTY | `fsd init requires an interactive terminal` | 1 |
| Unknown command or option | commander error + `fsd --help` | 1 |
| State changed after the summary (new conflict) | `state changed since the summary` (nothing written) | 1 |
| Another fsd run in progress | `another fsd run is in progress` | 1 |
| Interrupted previous run found | `recovered an interrupted run` (warning; continues) | — |
| Failure in a phase | `<ação> failed and was undone (<fase>: <motivo>)`, `<ação>` = `install`, `upgrade`, `remove` or `enable` | 1 |
| Cancelled during the phases | `cancelled (changes undone)` | 130 |
| `fsd update skill <nome>` not installed | `skill <nome> is not installed` | 1 |
| `fsd update skill <nome>` not in the catalog | `skill <nome> not found in catalog` | 1 |
| `fsd update skill` or `fsd link skill` with a conflict and without `--force` | `skill <nome>: <caminho> exists and is not managed by fsd (use --force to replace)` | 1 |
| `fsd link skill <nome>` not installed | `skill <nome> is not installed` | 1 |
| `-f` / `--force` outside `update skill` and `link skill`; grouped short flags (`-usf`) | usage error | 1 |
| `fsd update` without network | failure message from the npm query | 1 |
| `fsd update` via `npx` | `nothing to update (not installed globally)` | 0 |
| Skill without a valid version in the catalog | `skill x: missing or invalid 'metadata.version' in SKILL.md` | 1 |
| A skill with the same name already exists outside the registry and the user did not choose to replace it | `skip <nome> (folder exists and is not managed by fsd)` | 0 |
| `installed.json` or `config.json` unreadable | continues with the defaults / `not installed`, without an error | 0 |
| Cancelled in the wizard (`ctrl+c`) | `cancelled` | 130 |
| I/O failure (permission, disk) | Node message + path | 1 |
| Success, including `skip` | — | 0 |

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Acceptance

None
