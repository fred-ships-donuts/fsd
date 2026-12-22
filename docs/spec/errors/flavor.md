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
| `config.json` unreadable | continues with the defaults, without an error | 0 |
| `installed.json` not valid JSON, with no `skills` map or written by a newer fsd | the run stops in Verify with the reason (for example `<file> is not valid JSON; fix it or remove it by hand`), nothing written | 1 |
| Cancelled in the wizard (`ctrl+c`) | `cancelled` | 130 |
| I/O failure (permission, disk) | Node message + path | 1 |
| Success, including `skip` | — | 0 |

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | a failed or cancelled run exits 0 | A1, A4 |
| N2 | a run writes after the state changed since the summary | A2 |

## External behavior

None - the usage errors are printed by `commander`, a pinned dependency, and fsd's own tests cover them.

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

### A1 Exit codes

The fsd binary SHALL exit 0 on success (a `skip` included), 1 on an error and 130 when the user cancels, with the messages of the table above.

### A2 A state change after the summary writes nothing

IF the state changed after the summary THEN the run SHALL print `state changed since the summary`, SHALL write nothing and SHALL exit 1.

### A3 One run at a time

IF another fsd run is in progress THEN fsd SHALL print `another fsd run is in progress` and exit 1.

### A4 A failed phase is undone and named

IF a phase fails THEN fsd SHALL print `<ação> failed and was undone (<fase>: <motivo>)` and exit 1.

### A5 Update of a skill fsd does not know

IF `fsd update skill <nome>` names a skill that is not installed or not in the catalog THEN fsd SHALL print `skill <nome> is not installed` or `skill <nome> not found in catalog` and exit 1.
