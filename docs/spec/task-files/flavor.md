# Tasks in nook/

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

### 4.5 Tasks in `nook/`

A task is a **folder** with a plan in Markdown and short steps in YAML. Tasks exist only in the project scope (`<cwd>/nook/`); the global scope has no tasks. The agent (Claude Code) does the work, guided by the `fsd-nook-tasks` skill (3); the CLI only creates, reads, changes the status of and moves the files.

```text
nook/bench/login-oauth/
  plan.md            # spec e plano da task; status da task no frontmatter
  01-schema.yaml     # passo curto, com status próprio
  02-endpoint.yaml
```

**Title.** Every control character (C0, `\x00`–`\x1f`, including `\t`, `\r` and `\n`, and DEL `\x7f`) in the title of a task or of a step becomes a space, repeated spaces become one, and the ends are trimmed, before the slug and the write (`normalizeTitle` in `core/slug.ts`, used by `task new` and `task step add`). This way, the `# <título>` of `plan.md` stays on a single line, and no terminal sequence reaches the files. On read, a `title` written by hand as a number or boolean (`title: 2026`) counts as text and is not rewritten.

**Name from the argument.** The `<task>` of the commands is untrusted input (it comes from the agent). `core/` only accepts a name that is a valid slug (`isSlug`: `^[a-z0-9]+(-[a-z0-9]+)*$`, up to 60 characters); any other value, such as `../x`, `a/b` or `.`, never becomes a path and is treated as a task that does not exist (`task <x> not found`). This applies to every caller (`readTask`, `locateTask`, `findTask`), not only to `commands/`.

**Name (slug).** The folder is named after the slug of the title: letters without a decomposition are replaced through a small map (`ß→ss`, `æ→ae`, `ø→o`, `ł→l`, `đ→d`, `œ→oe`, `þ→th`, and the matching uppercase letters), `normalize('NFD')`, marks (`\p{M}`) removed, lowercase, any sequence outside `[a-z0-9]` becomes a `-`, no `-` at the ends, and at most 60 characters (cut at the last `-` before the limit, because of long paths on Windows). `"Straße"` becomes `strasse`. A slug that is a Windows reserved name (`con`, `nul`, `aux`, `prn`, `com1`…`com9`, `lpt1`…`lpt9`) is an error. `"Login OAuth"` becomes `login-oauth`. The slug is unique across all of `nook/`: if it already exists in `bench/`, `rack/` or `fridge/`, it is an error, and the message shows the slug, because different titles can produce the same slug. A title that produces an empty slug (for example, written entirely in a non-Latin script) is an error, and the message suggests a title with Latin letters.

**`plan.md`.** YAML frontmatter followed by a free body (spec and plan):

```markdown
---
title: Login OAuth
status: in_progress
createdAt: 2026-11-07T12:00:00.000Z
updatedAt: 2026-11-07T12:00:00.000Z
---

# Login OAuth
```

| Task `status` | Folder |
|---|---|
| `in_progress` | `nook/bench/<slug>/` |
| `done` | `nook/rack/<slug>/` |
| `archived` | `nook/fridge/<slug>/` |

The folder and the `status` always match, and the CLI changes both together (5.5). A task whose folder does not match its `status` shows as `invalid` in `fsd task list`.

**Step `NN-<slug>.yaml`.** `NN` has at least two digits and is sequential from `01` (the next one is the highest existing plus one; free numbers are not reused; after `99` comes `100`). Steps are ordered by number, not by name. The `<slug>` comes from the step title, by the rule above. Only files that match `^\d{2,}-[a-z0-9-]+\.yaml$` count as steps; the other files in the folder (notes, `foo.yaml`, `1-x.yaml`, temporary files) are ignored. Two files with the same number (`01-a.yaml` and `01-b.yaml`, or `01-a.yaml` and `001-b.yaml`) make the task `invalid` (`step number 01 is used by more than one file`), and so does a step numbered zero (`00-x.yaml`) (`step numbers start at 01`). A `plan.md` or step that is a symbolic link makes the task `invalid` (`<arquivo>: is a symbolic link`, in the `<arquivo>: <motivo>` format of the others): the write replaces the file with a new one and would turn the link into a regular file. On rewrite, the new file gets the permission (mode) of the original. In `bench/`, `rack/` and `fridge/`, these count as a task: every folder (a folder whose name is not a slug is `invalid`), every folder that is a symbolic link (`invalid`, `<slug>: is a symbolic link`) and every regular file **whose name is a slug** (`invalid`, `<slug>: is not a folder`). These entries show in `list`, are not read and, when the name is a slug, make `task new` refuse the name (`already exists`). A loose file whose name is not a slug (`README.md`, `notas.txt`) is ignored, like the loose files inside the task folder.

```yaml
title: Criar o schema
status: pending
description: |
  Tabela users_oauth com provider, subject e user_id.
updatedAt: 2026-11-07T12:00:00.000Z
```

Step `status`: `pending`, `in_progress`, `done` or `skipped` (the step no longer makes sense; it counts as closed for `task done`). `description` is optional. `title` is non-empty text and `status` must be one of these values; a required field that is missing or of the wrong type makes the task `invalid`, with the reason. An unreadable step invalidates the whole task: `task done` exits with `task <task> is invalid: <motivo>`, not with `open steps`.

**Preservation.** The CLI only reads and writes the fields above, and only writes when something changed. The other fields and the YAML comments are preserved (the content, not necessarily the byte-for-byte formatting of untouched nodes). In `plan.md`, only the block between the `---` lines is parsed, and the body keeps its exact bytes (including CRLF). The YAML is 1.2 core: an unquoted `createdAt` stays text, and a title `no` does not become a boolean. Long lines are not folded. The frontmatter is the block at the start of the file between two `---` lines (BOM and CRLF accepted); without it, the task is `invalid`. On rewrite, the file's line ending (LF or CRLF) is kept, and changing a value keeps the comment on the same line (`status: pending # nota`). Unreadable frontmatter or YAML (including a block that is not a map): the task shows as `invalid` in `list`, and the commands that change it exit with exit 1, without touching anything.

**Concurrent editing.** The user and the agent can edit the same file. Before renaming the temporary file over it, the CLI rereads the file and compares it with what it read at the start. If it changed, it redoes the read and the change once; if it changed again, it exits with `<arquivo> changed while writing, try again` (exit 1, with the relative path of the file). Temporary files stay in the same folder with a hidden name (`.plan.md.<pid>.tmp`), and the listing and the reading of steps ignore files that start with `.`.

**Cycle.** `bench` (`in_progress`) → `fsd task done` → `rack` (`done`) → `fsd task archive` → `fridge` (`archived`). There is no way back in this version. Steps only change while the task is on the `bench`.

**Directories and project root.** The `cwd` decides the project, and the CLI does not search parent directories (4.2). So that an agent does not create `src/nook/` by mistake, `fsd task new` requires the `cwd` to already have `nook/` or `.fsd/`; with neither, it exits with `no nook/ or .fsd/ here: run from the project root` (exit 1). The other task commands require `nook/` (without it, the same error; `list` without `nook/` prints nothing, with exit 0). `fsd task new` creates `nook/bench/` if it is missing, and `done` and `archive` create `nook/rack/` and `nook/fridge/`. No task command creates the base structure (4.2). The only effect in `.fsd/` is the journal of `done`/`archive` (6.9), which creates `.fsd/cache/` if it is missing.

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Acceptance

None
