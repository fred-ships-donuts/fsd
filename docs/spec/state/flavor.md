# Destinations, registry and state

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

### 4.1 Skill destinations

| Scope | Path | When |
|---|---|---|
| Global | `~/.fsd/skills/<nome>` | "Global" chosen in the Scope step |
| Project | `<cwd>/.fsd/skills/<nome>` | "Local" chosen in the Scope step |

For Claude Code to see the skill, the CLI creates a **symbolic link** `<raiz>/.claude/skills/<nome>` → `<raiz>/.fsd/skills/<nome>` (on Windows, a junction). If a skill with the same name already exists at that path (and it is not a link to ours), it is a **conflict** (rule 3 of the installation). `Uninstall` removes the link only when it points to the registered skill. **Failing to create the link fails the installation of that skill and undoes everything the attempt did** (rule 9).

`~` is `os.homedir()` (on Windows, `%USERPROFILE%`). `<cwd>` is the directory the command was run from; the CLI does not look for the git root.

### 4.2 CLI directory structure

Follows `docs/FSD-ARCHITECTURE.md`. Each scope has a system directory `.fsd/` and a workspace `bakery/`, at the root of the scope. Skills live inside `.fsd/`, in `.fsd/skills/`:

| Scope | Root | Content |
|---|---|---|
| Global | `~` | `~/.fsd/` and `~/bakery/` |
| Project | `<cwd>` | `<cwd>/.fsd/` and `<cwd>/bakery/` |

| Directory | Content |
|---|---|
| `.fsd/installed.json` | skills installed in the scope (4.3) |
| `~/.fsd/config.json` | preferences (8.2); global scope only |
| `.fsd/oven/`, `.fsd/cache/`, `.fsd/logs/` | internal CLI system, created empty |
| `bakery/kitchen/`, `bakery/bakers/` | user workspace, created empty |

**Base structure.** When the summary of the Install flow is confirmed (like any software installation), the CLI creates, in the chosen scope and if they do not exist yet, `bakery/kitchen/`, `bakery/bakers/`, `.fsd/oven/`, `.fsd/cache/` and `.fsd/logs/`. The other `bakery/` directories (`bench/`, `cookbook/`, `rack/`, `fridge/`) are not created. Cancelling creates nothing, and the Uninstall flow neither creates nor removes the structure. `fsd init` writes nothing when it opens.

Paths are computed only from `os.homedir()` and the `cwd`: the CLI does not search or read other directories to decide where `.fsd/` and `bakery/` live. In the project scope, `.fsd/installed.json`, `.fsd/oven/` and `bakery/` can be versioned with the repository, at the user's discretion.

**`.gitignore`.** In the project scope, together with the base structure (when the Install flow is confirmed), the CLI ensures that `<cwd>/.gitignore` has the lines `.fsd/cache/` and `.fsd/logs/`: it appends at the end only the missing ones (exact line comparison, without interpreting patterns) and creates the file if it does not exist. Nothing else in the file changes, and a second installation changes nothing. The global scope never touches `.gitignore`. The write is part of the Apply phase (6.9), with a backup (a text write, not a JSON write), and is undone with the rest. If the file does not end in a line break, a line break comes before the appended lines; the existing line ending (LF or CRLF) is kept; the comparison ignores spaces at the ends and the BOM. The plan check accepts this path, which is outside `.fsd/` and `bakery/`.

Every write in `.fsd/` is atomic (writes to a temporary file and renames it).

### 4.3 `installed.json` registry

```json
{
  "schema": 1,
  "skills": {
    "fsd-flavor": {
      "scope": "global",
      "version": "1.0.0-alpha.2",
      "path": "/home/fulano/.fsd/skills/fsd-flavor",
      "installedAt": "2026-10-31T12:00:00.000Z",
      "updatedAt": "2026-10-31T12:00:00.000Z"
    }
  }
}
```

Optional field `"linked": false`: the skill was installed in `.fsd/skills/<nome>` **without** the link in `.claude/skills/<nome>`, because an original that the user chose to keep already exists there (6.2, rule 3). Absent means `true`.

Optional field `"contentHash": "sha256:<hex>"`: the fingerprint of the folder as fsd wrote it (every file's relative path, size and bytes, in path order). An upgrade of a copy whose fingerprint no longer matches is refused with `skill <nome>: <pasta> was changed after it was installed (use --force to replace it)`, so the user's edits are not lost unasked; `fsd update skill --force` replaces it. Absent in entries written before it existed: no check.

A run refuses to write over an `installed.json` that is not valid JSON, has no `skills` map or has a `schema` above 1 (written by a newer fsd): it stops in Verify with the reason, so the other entries are never lost.

**The registry is the source of truth.** The CLI knows what it installed and where by looking at `installed.json`, not by searching `.fsd/skills/`. The state shown in the skill steps, the update and `Uninstall` never scan the Claude directory: they read the registry and act on the stored `path` (absolute, set at installation).

### 4.4 Skill state

The state comes from comparing the registered version with the catalog's `metadata.version`, by semver 2.0.0 precedence (section 11 of the specification at semver.org): `1.0.0-alpha.2 < 1.0.0-alpha.10 < 1.0.0-beta < 1.0.0`. The comparator is implemented in `src/cli/core/semver.ts`, with no extra dependency; build metadata (`+...`) is ignored.

| State | Condition |
|---|---|
| `not installed` | not in `installed.json` |
| `up to date` | registered version >= catalog |
| `outdated` | registered version < catalog |
| `missing` | in `installed.json` but the folder of the stored `path` no longer exists (deleted by hand) |

`missing` is resolved by `Install` (reinstalls and updates the registry) or by `Uninstall` (only clears the entry). If `installed.json` is absent or unreadable, the state of every skill is `not installed`; nothing is discovered or deleted in the Claude directory.

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | the wizard writes outside the chosen scope | A3 |
| N2 | `Uninstall` leaves a link to a removed skill folder | A7 |

## External behavior

| Behavior | Verified by | Evidence |
| --- | --- | --- |
| Claude Code loads a skill from `.claude/skills/<name>/SKILL.md`, in the project or in `~` | doc | https://code.claude.com/docs/en/skills |

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

Item 12.6 was removed (#404); `A2` is not reused.

### A1 12.4 Installing all skills in an empty `HOME` creates each one with a tree identical to the catalog's (minus `evals/` and `README.md`), in `<destino>/<name>/`, and registers them in `installed.json`.

WHEN all skills are installed in an empty `HOME` THEN the wizard SHALL create each one in `<destino>/<name>/` with a tree identical to the catalog's, minus `evals/` and `README.md`, and SHALL register each one in `installed.json`.

### A3 12.7 In the project scope, the wizard writes only in `./.fsd` (including `./.fsd/skills`), `./.claude/skills` (only the links) and `./bakery`, and does not touch `~/.claude`, `~/.fsd` or `~/bakery`, except `config.json` (8.2).

WHILE the project scope is chosen, the wizard SHALL write only in `./.fsd` (including `./.fsd/skills`), `./.claude/skills` (only the links) and `./bakery`, and SHALL NOT touch `~/.claude`, `~/.fsd` or `~/bakery`, except `config.json` (8.2).

### A4 12.8 Installing a registered skill whose version is lower than the catalog's does an `upgrade` and keeps the registry consistent.

WHEN the user installs a registered skill whose version is lower than the catalog's THEN the wizard SHALL upgrade it and SHALL keep the registry consistent.

### A5 12.11 Deleting a skill's folder by hand makes the wizard show `missing`; installing restores it and `Uninstall` clears the entry.

IF a skill's folder is deleted by hand THEN the wizard SHALL show the skill as `missing`, installing SHALL restore it, and `Uninstall` SHALL clear its entry.

### A6 12.20 Confirming the Install flow creates `bakery/kitchen`, `bakery/bakers`, `.fsd/oven`, `.fsd/cache` and `.fsd/logs` in the chosen scope (in `~` for global); cancelling, `fsd init` when it opens and the Uninstall flow create nothing.

WHEN the Install flow is confirmed THEN fsd SHALL create `bakery/kitchen`, `bakery/bakers`, `.fsd/oven`, `.fsd/cache` and `.fsd/logs` in the chosen scope (in `~` for global); cancelling, `fsd init` when it opens and the Uninstall flow SHALL create nothing.

### A7 12.21 Each installed skill has the link `.claude/skills/<nome>` → `.fsd/skills/<nome>`; `Uninstall` removes the link together with the folder.

WHEN a skill is installed THEN fsd SHALL create the link `.claude/skills/<nome>` → `.fsd/skills/<nome>`, and `Uninstall` SHALL remove the link together with the folder.

### A8 12.38 When the Install flow is confirmed in the project scope, `.gitignore` gets `.fsd/cache/` and `.fsd/logs/` without duplicating lines or changing the rest; in the global scope, no `.gitignore` is touched.

WHEN the Install flow is confirmed in the project scope THEN fsd SHALL append to `.gitignore` only the missing lines of `.fsd/cache/` and `.fsd/logs/`, with no duplicate and no other change; in the global scope it SHALL touch no `.gitignore`.
