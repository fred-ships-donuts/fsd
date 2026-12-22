# Interactive wizard

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

### 6.1 Structure of every screen

```
┌─ header ────────────────────────────────────────────────┐
│  <logo>                                                 │
│  <CLI name>  v<version>   <other header items>          │
└─────────────────────────────────────────────────────────┘

  <step title>
  <step content: menu, list, selection or summary>

  [██████░░░░░░░░░░░░░░░░░░]  step 3 of 7        <footer>
```

- **Header**: on the start screen, the 🍩 emoji in character blocks and the name `FRED` / `SHIPS` / `DONUTS` in pixel letters, stacked to the right of the donut, inside a frame that takes the window width and at most 35% of the height (the content is left-aligned). Everything follows the window size, with 80 × 24 as the starting size; the rules, the sizes and the origin of the images are in 6.10. In the steps, the header is a small frame (or one line, in a short window) with the CLI name, the version (the one in `package.json`), the scope and the current step. Without color, the one-line logo comes back.
- **Body**: one step per screen. The wizard takes the whole terminal (width and height, following resizes) and runs in the terminal's alternate screen; on exit, the terminal returns to what it was before.
- **Footer**: progress bar (6.4) and the step's key hint (e.g. `↑↓ move · space mark · enter confirm · ← back`).

### 6.2 Flows and steps

The menu (step 0) chooses the flow. It is not counted by the bar. `Exit` exits with 0.

| Menu | Effect |
|---|---|
| `Install` | Install flow (below). It also updates the skills: a registered skill with a lower version than the catalog's is installed over. There is no "Update" item in the menu. |
| `Uninstall` | Uninstall flow (6.8). |
| `Exit` | Exits with 0. |

**Install flow**

| # | Step | Content | Note |
|---|---|---|---|
| 1 | Scope | Global (`~/.fsd/skills`) or local (`./.fsd/skills`) | |
| 2 | Skills | `Select all` or individual choice | **Starts with all checked.** Each item shows name, version and the state in the scope (4.4). |
| 4 | Conflicts | For each chosen skill that has one with the same name that is not ours (rule 3), the conflicting paths and the choice among the three options | **Conditional**: only appears if there is a conflict in the chosen scope. |
| 5 | Update | Two options: update the CLI when opening `fsd init` (`autoUpdate`) and make `fsd update` also update the skills (`updateSkills`) | Section 7. |
| 6 | Theme | Donut (default), Strawberry, Milk chocolate, Sprinkles | The user chooses the colors; the preview appears on the screen itself. |
| 7 | Summary | Everything that was chosen + confirm and install | Last step. On confirmation, it creates the base structure (4.2), runs the installation and shows the result for each skill. |

Installation rules, applied when the summary is confirmed:

1. "Already installed" means listed in the scope's `installed.json`. If it is listed: with a higher catalog version, it installs over (`upgrade`); equal or lower, `skip (up to date)`, with no error.
2. State `missing` (listed in the registry, folder deleted by hand): reinstalls and updates the registry.
3. If a skill with the same name that is not ours already exists, it is a **conflict**: a folder in `.fsd/skills/<nome>` that is not listed in the registry, or anything in `.claude/skills/<nome>` that is not the link to ours. The **Conflicts** step (4) warns about each conflict, shows the paths and asks for one choice per conflict:
   - **Keep the original and skip ours** (`keep`, **default**): nothing is changed; result `skip` with a warning.
   - **Install ours and keep the original** (`unlinked`): ours is installed in `.fsd/skills/<nome>` and registered with `linked: false`, **without** creating the link; Claude Code keeps loading the original. The user links ours later with `fsd link skill <nome>` (5.4). It exists only when the original is in `.claude/skills/<nome>`; if the original is a folder in `.fsd/skills/<nome>`, the path is the same as ours and only `keep` and `replace` remain.
   - **Replace the original with ours** (`replace`): the original is swapped for ours and the link is created. The original is deleted only after the whole skill has succeeded (rule 9).
   The summary shows the choice made for each conflict. These are the only checks outside the registry, made at write time.
4. Installing over removes the registered folder and copies again (full replacement, no merge, so no orphan files are left).
5. Creates the destination directory if it does not exist. Preserves the execute bit of the scripts (`scripts/*.py`).
6. Registers the skill in the scope's `.fsd/installed.json` (version, path and dates). Nothing is written inside the skill folder. The registry is the last step, written only after the copy and the link (when there is a link) have succeeded.
7. With no conflict at all, the Conflicts step is skipped.
8. The base structure (4.2) is created by the wizard in the Prepare phase (6.9), after the summary is confirmed. `plan/install.ts` does **not** create it (only the skill destination and the `installed.json`), so that `fsd update skill` never creates it.
9. **All or nothing:** execution after confirmation happens in phases (6.9). If any phase fails, the CLI undoes everything the attempt did and restores what it displaced, reports `<ação> failed and was undone (<fase>: <motivo>)`, where `<ação>` is `install`, `upgrade`, `remove` or `enable` (the plan's action; in a mixed plan the first that applies wins: install > upgrade > enable), and exits with exit 1. If the undo also fails, it appends `; undo failed (<motivo>); run fsd again to recover`.
10. **Interruption before confirming.** While the summary is not confirmed, nothing is written: `ctrl+c` at any step (including on the summary screen, before `enter`) exits with 130 and leaves the disk identical to before (no new `bakery/`, `.fsd/`, `.claude/` or `config.json`). An installation done right after, in the normal flow, finishes with no error and no leftovers: one folder per skill in `.fsd/skills`, a single link per skill in `.claude/skills` pointing to it, one entry per skill in the registry, no temporary files or duplicate copies, and further runs (`skip (up to date)`) change nothing.
11. **Interruption during execution.** `ctrl+c` during the phases undoes the attempt and exits with 130; if the process dies without being able to undo (kill, power loss), the next run recovers from the run journal, before anything else (6.9).

Navigation: `enter` advances, `←` (left arrow) goes back to the previous step keeping the choices, `ctrl+c` cancels without writing anything (exit 130). Nothing is written to disk before confirmation in the summary.

Implementation: each step is an Ink component in `.tsx`; `useInput` handles the keys, and header and footer are components shared by all screens.

### 6.3 Result

After the summary is confirmed, each skill shows a result line (`install`, `upgrade`, `remove` or `skip`, with version and destination; the result of `unlinked` is `install` with the note `original kept, not linked`), in the CLI palette. The CLI ends with exit 0, or 1 if there was an I/O failure. Confirming the Install flow also writes the preferences (8.2).

### 6.6 Input without a terminal

The wizard never opens without a TTY (`fsd init`). See 5.1.

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | a skill that is not ours is changed or removed without the user choosing `replace` | A2, A5, A6 |

## External behavior

| Behavior | Verified by | Evidence |
| --- | --- | --- |
| Claude Code loads a skill from `.claude/skills/<name>/SKILL.md`, so a same-name folder there is the one it loads | doc | https://code.claude.com/docs/en/skills |

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

### A1 12.3 The wizard's Skills step shows exactly the skills in `src/skills/` that have a `SKILL.md`, with the state of each one.

The wizard's Skills step SHALL show exactly the skills in `src/skills/` that have a `SKILL.md`, each with its state.

### A2 12.10 A skill with the same name that is not ours (a folder in `.fsd/skills` outside the registry, or anything in `.claude/skills/<nome>`) is never changed unless the user chooses to replace it in the summary, and is never removed by `Uninstall`.

IF a skill with the same name is not ours (a folder in `.fsd/skills` outside the registry, or anything in `.claude/skills/<nome>`) THEN the wizard SHALL change it only when the user chooses to replace it in the summary, and `Uninstall` SHALL NOT remove it.

### A3 12.12 In the wizard, `ctrl+c` writes nothing to `~/.fsd`; `←` goes back to the previous step keeping the choices.

WHEN the user presses `ctrl+c` in the wizard THEN it SHALL write nothing to `~/.fsd`, and WHEN the user presses `←` THEN it SHALL go back to the previous step keeping the choices.

### A4 12.19 The wizard menu has no "Update": `Install` updates the outdated skills.

The wizard menu SHALL have no "Update": `Install` SHALL update the outdated skills.

### A5 12.23 In a same-name skill conflict, the Conflicts step offers `keep` (default), `unlinked` and `replace`; with `keep` nothing changes on disk; with `replace` the original disappears only after success and the link is ours.

WHEN a same-name skill is in the way THEN the Conflicts step SHALL offer `keep` (default), `unlinked` and `replace`; `keep` SHALL change nothing on disk, and `replace` SHALL remove the original only after success and SHALL leave our link.

### A6 12.24 With `unlinked`, the original stays intact and loaded by Claude Code, ours exists in `.fsd/skills/<nome>` with `linked: false` and no link, and `Uninstall` of ours does not touch the original.

WHEN the user chooses `unlinked` THEN the original SHALL stay intact and loaded by Claude Code, ours SHALL exist in `.fsd/skills/<nome>` with `linked: false` and no link, and `Uninstall` of ours SHALL NOT touch the original.
