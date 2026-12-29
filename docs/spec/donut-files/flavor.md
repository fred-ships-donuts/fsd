# Donuts in bakery/

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

### 4.5 Donuts in `bakery/`

A donut is a **folder** with a plan in Markdown and short tasks in YAML. Donuts exist only in the project scope (`<cwd>/bakery/`); the global scope has no donuts. The agent (Claude Code) does the work, guided by the `fsd-expediter` skill and the skill of each stage (3); the CLI only creates, reads, changes the status of and moves the files.

```text
bakery/bench/login-oauth/
  prep.md                 # the donut plan; the donut status is in the frontmatter
  fry-01-schema.yaml      # a short task, with its own status
  fry-02-endpoint.yaml
```

**Title.** Every control character (C0, `\x00`–`\x1f`, including `\t`, `\r` and `\n`, and DEL `\x7f`) in the title of a donut or of a task becomes a space, repeated spaces become one, and the ends are trimmed, before the slug and the write (`normalizeTitle` in `core/slug.ts`, used by `donut new` and `fry add`). This way, the `# <título>` of `prep.md` stays on a single line, and no terminal sequence reaches the files. On read, a `title` written by hand as a number or boolean (`title: 2026`) counts as text and is not rewritten.

**Name from the argument.** The `<donut>` of the commands is untrusted input (it comes from the agent). `core/` only accepts a name that is a valid slug (`isSlug`: `^[a-z0-9]+(-[a-z0-9]+)*$`, up to 60 characters); any other value, such as `../x`, `a/b` or `.`, never becomes a path and is treated as a donut that does not exist (`task <x> not found`). This applies to every caller (`readTask`, `locateTask`, `findTask`), not only to `commands/`.

**Name (slug).** The folder is named after the slug of the title: letters without a decomposition are replaced through a small map (`ß→ss`, `æ→ae`, `ø→o`, `ł→l`, `đ→d`, `œ→oe`, `þ→th`, and the matching uppercase letters), `normalize('NFD')`, marks (`\p{M}`) removed, lowercase, any sequence outside `[a-z0-9]` becomes a `-`, no `-` at the ends, and at most 60 characters (cut at the last `-` before the limit, because of long paths on Windows). `"Straße"` becomes `strasse`. A slug that is a Windows reserved name (`con`, `nul`, `aux`, `prn`, `com1`…`com9`, `lpt1`…`lpt9`) is an error. `"Login OAuth"` becomes `login-oauth`. The slug is unique across all of `bakery/`: if it already exists in `bench/`, `rack/` or `fridge/`, it is an error, and the message shows the slug, because different titles can produce the same slug. A title that produces an empty slug (for example, written entirely in a non-Latin script) is an error, and the message suggests a title with Latin letters.

**`prep.md`.** YAML frontmatter followed by a free body (spec and plan):

```markdown
---
title: Login OAuth
status: in_progress
createdAt: 2026-11-07T12:00:00.000Z
updatedAt: 2026-11-07T12:00:00.000Z
---

# Login OAuth
```

| Donut `status` | Folder |
|---|---|
| `in_progress` | `bakery/bench/<donut>/` |
| `done` | `bakery/rack/<donut>/` |
| `archived` | `bakery/fridge/<donut>/` |

The folder and the `status` always match, and the CLI changes both together (5.5). A donut whose folder does not match its `status` shows as `invalid` in `fsd donut list`.

**Task `fry-NN-<slug>.yaml`.** `NN` has at least two digits and is sequential from `01` (the next one is the highest existing plus one; free numbers are not reused; after `99` comes `100`). Tasks are ordered by number, not by name. The `<slug>` comes from the task title, by the rule above. Only files that match `^fry-(\d{2,})-[a-z0-9-]+\.yaml$` count as tasks; the other files in the folder (notes, `foo.yaml`, `fry-1-x.yaml`, `01-x.yaml`, temporary files) are ignored. Two files with the same number (`fry-01-a.yaml` and `fry-01-b.yaml`, or `fry-01-a.yaml` and `fry-001-b.yaml`) make the donut `invalid` (`task number 01 is used by more than one file`), and so does a task numbered zero (`fry-00-x.yaml`) (`task numbers start at 01`). A `prep.md` or task that is a symbolic link makes the donut `invalid` (`<arquivo>: is a symbolic link`, in the `<arquivo>: <motivo>` format of the others): the write replaces the file with a new one and would turn the link into a regular file. On rewrite, the new file gets the permission (mode) of the original. In `bench/`, `rack/` and `fridge/`, these count as a donut: every folder (a folder whose name is not a slug is `invalid`), every folder that is a symbolic link (`invalid`, `<slug>: is a symbolic link`) and every regular file **whose name is a slug** (`invalid`, `<slug>: is not a folder`). These entries show in `list`, are not read and, when the name is a slug, make `donut new` refuse the name (`already exists`). A loose file whose name is not a slug (`README.md`, `notas.txt`) is ignored, like the loose files inside the donut folder.

```yaml
title: Criar o schema
status: pending
description: |
  Tabela users_oauth com provider, subject e user_id.
updatedAt: 2026-11-07T12:00:00.000Z
```

Task `status`: `pending`, `in_progress`, `done` or `skipped` (the task no longer makes sense; it counts as closed for `donut takeout`). `description` is optional. `title` is non-empty text and `status` must be one of these values; a required field that is missing or of the wrong type makes the donut `invalid`, with the reason. An unreadable task invalidates the whole donut: `donut takeout` exits with `donut <donut> is invalid: <motivo>`, not with `open tasks`.

**Preservation.** The CLI only reads and writes the fields above, and only writes when something changed. The other fields and the YAML comments are preserved (the content, not necessarily the byte-for-byte formatting of untouched nodes). In `prep.md`, only the block between the `---` lines is parsed, and the body keeps its exact bytes (including CRLF). The YAML is 1.2 core: an unquoted `createdAt` stays text, and a title `no` does not become a boolean. Long lines are not folded. The frontmatter is the block at the start of the file between two `---` lines (BOM and CRLF accepted); without it, the donut is `invalid`. On rewrite, the file's line ending (LF or CRLF) is kept, and changing a value keeps the comment on the same line (`status: pending # nota`). Unreadable frontmatter or YAML (including a block that is not a map): the donut shows as `invalid` in `list`, and the commands that change it exit with exit 1, without touching anything.

**Concurrent editing.** The user and the agent can edit the same file. Before renaming the temporary file over it, the CLI rereads the file and compares it with what it read at the start. If it changed, it redoes the read and the change once; if it changed again, it exits with `<arquivo> changed while writing, try again` (exit 1, with the relative path of the file). Temporary files stay in the same folder with a hidden name (`.prep.md.<pid>.tmp`), and the listing and the reading of tasks ignore files that start with `.`.

**Cycle.** `bench` (`in_progress`) → `fsd donut takeout` → `rack` (`done`) → `fsd donut archive` → `fridge` (`archived`). There is no way back in this version. Tasks only change while the donut is on the `bench`.

**Directories and project root.** The `cwd` decides the project, and the CLI does not search parent directories (4.2). So that an agent does not create `src/bakery/` by mistake, `fsd donut new` requires the `cwd` to already have `bakery/` or `.fsd/`; with neither, it exits with `no bakery/ or .fsd/ here: run from the project root` (exit 1). The other donut commands require `bakery/` (without it, the same error; `list` without `bakery/` prints nothing, with exit 0). `fsd donut new` creates `bakery/bench/` if it is missing, and `done` and `archive` create `bakery/rack/` and `bakery/fridge/`. No donut command creates the base structure (4.2). The only effect in `.fsd/` is the journal of `done`/`archive` (6.9), which creates `.fsd/cache/` if it is missing.

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | a name from the agent becomes a path outside `bakery/` | A2 |
| N2 | the CLI loses a field, a comment or the body of a file it rewrites | A6, A7 |
| N3 | `donut new` creates a `bakery/` in a subfolder by mistake | A8 |

## External behavior

None - the donuts are local files, read and written with Node's `fs`.

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

### A1 Control characters leave the title

WHEN a title is given to `donut new` or `fry add` THEN fsd SHALL turn each control character into a space, SHALL collapse repeated spaces and SHALL trim the ends, before the slug and the write.

### A2 A name from the agent never becomes a path

IF `<donut>` is not a slug (`^[a-z0-9]+(-[a-z0-9]+)*$`, up to 60 characters) THEN `core/` SHALL treat it as a donut that does not exist and SHALL NOT turn it into a path.

### A3 The slug of the title

WHEN `donut new` makes the slug of a title THEN `"Login OAuth"` SHALL become `login-oauth` and `"Straße"` `strasse`, and IF the slug is empty, a Windows reserved name, or already in `bench/`, `rack/` or `fridge/` THEN it SHALL exit 1 with a message that shows the slug.

### A4 Folder and status match

The folder of a donut SHALL match its `status` (`in_progress` in `bench/`, `done` in `rack/`, `archived` in `fridge/`), and a donut whose folder and `status` disagree SHALL show as `invalid` in `fsd donut list`.

### A5 A broken numbering or a link makes the donut invalid

IF two task files have the same number, a task is numbered zero, or a `prep.md` or a task is a symbolic link, THEN the donut SHALL be `invalid` with the reason: `task number <NN> is used by more than one file`, `task numbers start at 01` or `<file>: is a symbolic link`.

### A6 A rewrite keeps what is not the CLI's

WHEN the CLI rewrites a `prep.md` or a task THEN it SHALL change only its own fields and SHALL keep the other fields, the YAML comments, the line ending and the exact bytes of the `prep.md` body.

### A7 A file that keeps changing is not overwritten

IF the file changed again after one retry of the write THEN the CLI SHALL exit 1 with `<file> changed while writing, try again`.

### A8 Donuts start from the project root

IF the `cwd` has neither `bakery/` nor `.fsd/` THEN `fsd donut new` SHALL exit 1 with `no bakery/ or .fsd/ here: run from the project root`.
