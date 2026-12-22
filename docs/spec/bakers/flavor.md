# Baker definitions in bakery/bakers/

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves; the user defines who does the work

## Behavior

Author's decision (PM, 2026-11-15). Project scope only (`<cwd>/bakery/bakers/`); the global scope has no `bakery/`.

**File.** A Baker is `bakery/bakers/<name>.md`. `<name>` is a slug (rule in `docs/spec/donut-files/flavor.md#45-donuts-in-bakery`) and is the id a Recipe (#21) uses. The user writes it; the CLI does not create, edit or validate these files in this version, and nothing runs a Baker.

**Format.** Markdown with YAML frontmatter. The Markdown body is optional and free, for people only: nothing reads it.

**Invalid Baker.** It is reported with the reason and ignored entirely (never partly used) when: the YAML cannot be read; a required field is missing or has the wrong type; the file name is not a valid slug (uppercase letters included); `name` differs from the file name without `.md`. This last rule is what guarantees that `name` is unique.

**Skill resolution.** Each name in `skills` is looked up in `.fsd/installed.json`, which is the source of truth (`docs/spec/state/flavor.md#43-installedjson-registry`), first in the project scope and then in the global one. `.fsd/skills/` is never scanned (this corrects the text of issue #22, which cited that folder). The states of `docs/spec/state/flavor.md#44-skill-state` are used. A skill that is `not installed` or `missing` does not invalidate the Baker: it is reported as not installed, with the command that fixes it (`fsd init`, Install flow). `installed.json` absent or unreadable: every skill is `not installed`.

**Installation does not create a Baker.** `bakery/bakers/` stays empty (`docs/spec/state/flavor.md`, lines 35 and 37, and A6 12.20).

## Inputs

Folder `<cwd>/bakery/bakers/`; file name `<name>.md` (slug). Frontmatter fields, exact lowercase names:

| Field | Type | Required |
|---|---|---|
| `name` | non-empty text, equal to the file name without `.md` | yes |
| `responsibilities` | list of short non-empty texts, at least one | yes |
| `craft` | short non-empty text, descriptive only (metadata) | yes |
| `skills` | list of catalog skill names; absent = none | no |

Full example, `bakery/bakers/backend-engineer.md` (the Recipe of #21 reuses this Baker):

```markdown
---
name: backend-engineer
responsibilities:
  - Implement the tasks of a donut in the backend code
  - Keep each task small and checked before it is closed
craft: Node and TypeScript services, careful with errors and exit codes
skills:
  - fsd-bakery-donuts
  - fsd-fry
---
Notes for people; nothing reads this body.
```

## Outputs and messages

There is no command, so there is no exit code. Texts, `<arquivo>` is the name with `.md`:

- `Baker <arquivo> is invalid: <reason>`
- `<reason>`: `name "<x>" differs from the file name`; `missing field <campo>`; `field <campo> has the wrong type`; `invalid file name`; `invalid YAML: <parser>`.
- `Baker <name>: skill <skill> is not installed (run fsd init, Install flow)`

## Edge cases

- Unknown key in the frontmatter: ignored, without error (forward compatible).
- `Backend.md`, or any name with an uppercase letter or not a slug: invalid, also on case-insensitive file systems.
- A file that does not end in `.md`, and subfolders: ignored.
- `responsibilities` empty, or with an empty item: invalid (`field responsibilities has the wrong type`).
- Skill in `skills` with state `outdated`: resolved normally, without a warning.
- Two identical skills in the list: accepted, without error.

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | an invalid Baker is partly used | A2, A3 |
| N2 | fsd creates or edits a Baker | A6 |

## External behavior

None - no third party is relied on; a Baker is a local file and its skills are looked up in `.fsd/installed.json`.

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

### A1 A valid Baker is accepted

WHEN `bakery/bakers/<name>.md` has every required field, a `name` equal to its file name and only installed skills THEN the Baker SHALL be accepted with no error and no skill note.

Check: Create `bakery/bakers/backend-engineer.md` with the example above and the two skills installed: no error, no skill note.

### A2 A `name` different from the file name invalidates the Baker

IF the `name` of a Baker differs from its file name THEN the Baker SHALL be reported as `Baker <file> is invalid: name "<name>" differs from the file name` and ignored.

Check: Change `name` to `backend` in the `backend-engineer.md` file: it prints `Baker backend-engineer.md is invalid: name "backend" differs from the file name` and the Baker is ignored.

### A3 A missing required field invalidates the Baker

IF a required field of a Baker is missing THEN the Baker SHALL be reported as `Baker <file> is invalid: missing field <field>` and ignored.

Check: Remove `craft`: it prints `Baker backend-engineer.md is invalid: missing field craft`.

### A4 An installed skill is resolved

WHEN a skill of a Baker is in `.fsd/installed.json`, of the project or the global scope, THEN the skill SHALL be resolved with no note.

Check: With `fsd-fry` in `.fsd/installed.json` (project or global), it is resolved without a note.

### A5 A skill outside `installed.json` does not invalidate the Baker

IF a skill of a Baker is not in `.fsd/installed.json` THEN the Baker SHALL stay valid and SHALL be reported as `Baker <name>: skill <skill> is not installed (run fsd init, Install flow)`.

Check: Remove `fsd-fry` from the registry: the Baker stays valid and it prints `Baker backend-engineer: skill fsd-fry is not installed (run fsd init, Install flow)`.

### A6 The Install flow does not create a Baker

WHEN the user confirms the Install flow in an empty project THEN fsd SHALL leave `bakery/bakers/` empty.

Check: Confirm the Install flow in an empty project and run `ls -A bakery/bakers`: it lists nothing.
