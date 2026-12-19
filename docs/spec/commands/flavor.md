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
| `fsd task new "<título>" [--json]`, `fsd task list [--all] [--json]`, `fsd task done <task>`, `fsd task archive <task>` | Creates, lists and moves the tasks in `nook/` (5.5). |
| `fsd task step add <task> "<título>" [--description <texto>] [--json]`, `fsd task step start <task> <n>`, `fsd task step done <task> <n>`, `fsd task step skip <task> <n>` | Creates the steps of a task and changes their status (5.5). |
| unknown command or option | commander's error message, a pointer to `fsd --help` and exit 1. |

There is no skill `list`, `install` or `uninstall`: what they did is in the wizard (6.2 and 6.8). `fsd -h` lists `init`, `update`, `update skill`, `link skill` and `task`, with the shortcuts. The shortcuts `-u`, `-s` and `-f` do not apply to `fsd task`.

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

## Acceptance

### A1 12.1 `fsd -v` and `fsd --version` print the version from `package.json` and exit with 0; `fsd`, `fsd -h` and `fsd --help` show the same help and exit with 0; an unknown command exits with 1.
