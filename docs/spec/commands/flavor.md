# Commands

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

A single binary, `fsd`, implemented with `commander`.

| Call | Result |
|---|---|
| `fsd` (no arguments) | Shows the help and exits with 0. |
| `fsd -h`, `fsd --help` | The same help, exit 0. |
| `fsd -v`, `fsd --version` | Prints the version from `package.json` and exits with 0. |
| `fsd init` | Opens the wizard (5.1). |
| `fsd update`, `fsd -u` | Updates the CLI (5.2). |
| `fsd update skill [nome]`, `fsd update -s [nome]`, `fsd -u -s [nome]` | Updates the installed skills (5.3). |
| `fsd update skill [nome] --force`, `fsd update skill [nome] -f`, `fsd -u -s -f [nome]` | Like the previous one, and replaces the original when there is a conflict with a skill of the same name (5.3). |
| `fsd link skill [nome]`, `fsd link -s [nome]` | Creates the link of installed skills that have no link (5.4). |
| `fsd link skill [nome] --force`, `fsd link skill [nome] -f`, `fsd link -s -f [nome]` | Like the previous one, and replaces the original that occupies the place of the link (5.4). |
| `fsd install skill [nome...] [--global] [--force]` | Installs or upgrades skills of the catalog (all, or only the names) in the project, or with `--global` in `~`, with the base structure, as the Install flow of the wizard (6.2). A skill of the same name that is in the way is kept and reported (exit 1); `--force` replaces it. From the home without `--global`: exit 1. |
| `fsd remove skill <nome...> [--global]` | Removes installed skills from the project, or with `--global` from `~`: the registered folder, our link and the entry, as the Remove flow (6.8). |
| `fsd list skill [--json]` | Lists the skills of the catalog with the version and the state in each scope (`not installed`, `up to date`, `outdated`, `missing`). `--json` prints `{"schema": 1, "skills": [{"name", "version", "global", "project"}]}`. |
| `fsd donut new "<título>" [--json]`, `fsd donut list [--all] [--json]`, `fsd donut takeout <donut>`, `fsd donut archive <donut>` | Creates, lists and moves the donuts in `bakery/` (5.5). |
| `fsd fry add <donut> "<título>" [--description <texto>] [--json]`, `fsd fry start <donut> <n>`, `fsd fry done <donut> <n>`, `fsd fry skip <donut> <n>` | Creates the tasks of a donut and changes their status (5.5). |
| unknown command or option | commander's error message, a pointer to `fsd --help` and exit 1. |

`fsd install skill`, `fsd remove skill` and `fsd list skill` do without a terminal what the wizard does (6.2 and 6.8), for scripts and agents. `fsd -h` lists `init`, `update`, `link`, `install`, `remove`, `list`, `donut`, `fry` and `check`, with the shortcuts. The shortcuts `-u`, `-s` and `-f` do not apply to `fsd donut` and `fsd fry`.

**Shortcuts `-u`, `-s` and `-f`.** `-u` (`--update`) is equivalent to the `update` command, `-s` (`--skill`, with an optional `nome`) is equivalent to `skill`, and `-f` is the short form of `--force`, an option of `update skill` and `link skill`. The shortcuts are root options that `fsd.ts` translates into the commands before dispatching:

- Each shortcut has the effect of the word it stands for, so the forms can be mixed: `fsd update skill [nome]`, `fsd update -s [nome]`, `fsd -u skill [nome]` and `fsd -u -s [nome]` do the same thing.
- `-s` only makes sense inside `update` or `link`; `fsd -s` alone is a usage error (exit 1).
- `-f` only makes sense in `update skill` or `link skill`; `fsd -f`, `fsd update -f` and `fsd -u -f` (without `skill`) are usage errors (exit 1).
- Each shortcut is a **separate** argument and they come **in this order**: `-u`, then `-s`, then `-f` (`fsd -u -s -f [nome]`; any subset that makes sense, such as `fsd -u -s [nome]`). Out of order (`fsd -s -u`, `fsd -f -s`) and grouped (`-us`, `-usf`, `-sf`) are usage errors (exit 1). In `fsd link`, the order is `-s`, then `-f`.
- Mixing a shortcut with another command (`fsd -u init`) is a usage error (exit 1).
- The result, the messages and the exit codes are identical to those of the long form.

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | an unknown command exits 0 | A1 |

## External behavior

None - the parsing is done by `commander`, a pinned dependency, and fsd's own tests cover it.

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

### A1 12.1 `fsd -v` and `fsd --version` print the version from `package.json` and exit with 0; `fsd`, `fsd -h` and `fsd --help` show the same help and exit with 0; an unknown command exits with 1.

WHEN the user runs `fsd -v` or `fsd --version` THEN fsd SHALL print the version from `package.json` and exit 0; `fsd`, `fsd -h` and `fsd --help` SHALL show the same help and exit 0, and an unknown command SHALL exit 1.
