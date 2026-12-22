# fsd update and fsd update skill

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

### 5.2 `fsd update`

- Updates the **CLI itself**, without opening the wizard and without requiring a TTY.
- Works regardless of the `autoUpdate` option (that option only applies to `fsd init`, see 7).
- If the CLI is not installed globally (run through `npx`), it reports that there is nothing to update and exits with 0 (7).
- If the `updateSkills` option (7, 8.2) is on, after updating the CLI it also updates the skills, like `fsd update skill`. Since the catalog lives inside the package, this step runs on the **new version** of the CLI (a new `fsd update skill` process), never in the old process.

### 5.3 `fsd update skill [nome]`

- Without `nome`, updates all installed skills; with `nome`, only that one.
- Reads the `installed.json` of the global scope and, if it exists, the project one (`<cwd>/.fsd/`). Acts on the stored `path`; does not scan `.fsd/skills/`.
- A registered skill whose version is lower than the catalog's gets an `upgrade` (same rules as 6.2). Up to date becomes `skip (up to date)`. `missing` is reinstalled.
- Does not install new skills (that is the wizard's `Install`).
- **Conflict.** If, at the link path (`.claude/skills/<nome>`) of a skill registered with a link, there is something that is not our skill's link, the skill is in conflict. Since the command is not interactive, **without `--force` the original is kept**: the skill is not touched, it prints `skill <nome>: <caminho> exists and is not managed by fsd (use --force to replace)` and the command ends with **exit 1** after processing the other skills.
- **`--force` / `-f`.** Resolves the conflicts by choosing **replace**: the original is swapped for ours and the link is created (all or nothing, 6.2 rule 9). Applies to one skill (`fsd update skill <nome> -f`) or to all skills in conflict (`fsd update skill -f`), without asking for confirmation; each replaced original shows in the output (`install <nome> ... replaced the original`). **It only resolves conflicts**: it does not reinstall an up-to-date skill and has no effect where there is no conflict.
- A skill registered with `linked: false` (4.3) has no conflict here: `update skill` only updates the folder in `.fsd/skills` and never touches the link. To link it, use `fsd link skill` (5.4).

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | an original skill is replaced without `--force` | A4 |

## External behavior

None - the update of the skills copies from the catalog in the installed package; the update of the CLI is in `docs/spec/self-update/flavor.md`.

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

### A1 12.16 `fsd -u` is equivalent to `fsd update`, and `fsd -u -s [nome]` to `fsd update skill [nome]`; `fsd -s` alone exits with 1.

The shortcut `fsd -u` SHALL do what `fsd update` does and `fsd -u -s [nome]` what `fsd update skill [nome]` does, and `fsd -s` alone SHALL exit 1.

### A2 12.17 `fsd update skill` updates all outdated skills; `fsd update skill <nome>` updates only that one; both exit with 0 when everything is up to date.

WHEN the user runs `fsd update skill` THEN fsd SHALL update every outdated skill, `fsd update skill <nome>` SHALL update only that one, and both SHALL exit 0 when everything is up to date.

### A3 12.18 With `updateSkills: true`, `fsd update` updates the CLI and then the skills using the new version of the CLI.

WHILE `updateSkills` is `true`, `fsd update` SHALL update the CLI and then the skills, using the new version of the CLI.

### A4 12.25 `fsd update skill` does not replace an original without `--force`/`-f` (exit 1, original intact); with the option, it replaces and links; `-f` outside `update skill`/`link skill`, shortcuts out of order and grouped shortcuts exit with 1.

IF `fsd update skill` finds an original in place THEN it SHALL replace it only with `--force`/`-f` (without it, exit 1 and the original intact), and `-f` outside `update skill`/`link skill`, shortcuts out of order and grouped shortcuts SHALL exit 1.
