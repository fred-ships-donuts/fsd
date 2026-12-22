# Craving (PRD)

- Stage: Craving
- Owner: PM
- Size limit: 40 lines (body, without this header block)
- Source: none (start of the chain)

## Problem

None

## Who

None

## Expected result

Given a catalog of skills versioned in this repository (`src/skills/`), let any machine install one or more skills in `~/.fsd/skills` (global) or `./.fsd/skills` (project) with a single command, and keep its own registry of what was installed.

The CLI has **a single binary, `fsd`**, with few commands:

- `fsd init` opens the interactive wizard, where skills are installed and removed and the scope, theme and update are chosen.
- `fsd update` updates the CLI itself; `fsd update skill [nome]` updates the installed skills.
- `fsd donut ...` creates and tracks the project donuts in `bakery/` (bench → rack → fridge, 4.5 and 5.5).
- `fsd -h`/`--help` shows the help (also shown when `fsd` is called without arguments) and `fsd -v`/`--version` shows the version.

Installing and removing skills only exists inside the wizard: there is no `fsd install` or `fsd uninstall`.

## Out of scope

- Creating/editing skills (authoring stays manual).
- Installing third-party skills or skills from arbitrary repositories.
- Publishing skills to a registry of our own.
