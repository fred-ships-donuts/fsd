# Recipes in bakery/cookbook/

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves; the user declares workflows the agent follows

## Behavior

Author's decision (PM, 2026-11-15). Project scope only (`<cwd>/bakery/cookbook/`); the global scope has no `bakery/`.

**File.** A Recipe is `bakery/cookbook/<name>.md`. `<name>` is a slug (rule in `docs/spec/donut-files/flavor.md#45-donuts-in-bakery`) equal to the `name` field. If `name` differs from the file name, the Recipe is reported as invalid and ignored, like a Baker (`docs/spec/bakers/flavor.md`). The user writes it; the CLI does not create, edit or validate Recipes in this version, and nothing runs them (the Oven is conceptual, #23): the agent follows them.

**Format.** Markdown with YAML frontmatter. The order of the `steps` list is the run order. The Markdown body is optional and free, for people only: nothing reads it.

**Validation order** (so the messages are reproducible): the YAML is read; required fields and types; `name` equal to the file name; the Bakers of the steps, in step order (the first failure is reported, with the step number); finally the skills (warnings, all of them).

**Missing Baker.** A step whose `baker` has no valid file in `bakery/bakers/` (missing, or invalid by the rules of `docs/spec/bakers/flavor.md`) invalidates the whole Recipe: it is reported with the step number and the Baker name, and it is not followed. A Baker never cites a Recipe, so there is no cycle and no cycle check.

**Missing skill.** A skill that is `not installed` or `missing` is only a warning with the command that installs it (`fsd init`, Install flow); the Recipe stays valid. Resolution is the one from the Bakers flavor: `.fsd/installed.json`, project scope first, then global. A step skill that the Baker does not list in `skills` is accepted: the Recipe decides.

**Dough.** The Dough has no file in the user's project. `docs/FSD-DOUGH.md` holds the principles of fsd itself and stays in the fsd documentation, without being copied; the project's principles are `bakery/kitchen/rules.md` (`docs/spec/kitchen/flavor.md`).

**Installation does not create a Recipe.** `bakery/cookbook/` is not created by `init` (`docs/spec/state/flavor.md`, line 37, and `docs/FSD-DIRECTORY-STRUCTURE.md`).

## Inputs

Folder `<cwd>/bakery/cookbook/`; file `<name>.md` (slug). Fields, exact lowercase names; unknown keys are ignored, as in Bakers:

| Field | Type | Required |
|---|---|---|
| `name` | slug, equal to the file name without `.md` | yes |
| `description` | one sentence, non-empty text | yes |
| `steps` | ordered list, at least one step | yes |
| `steps[].title` | non-empty text | yes |
| `steps[].baker` | `name` of a Baker (slug, never a path) | yes |
| `steps[].skills` | list of catalog skill names | no |
| `steps[].instruction` | text of what to do | no |

Full example, `bakery/cookbook/ship-feature.md`, with the `backend-engineer` Baker from the Bakers flavor (same name, same skills):

```markdown
---
name: ship-feature
description: Plan a task, build it and verify it.
steps:
  - title: Plan the task
    baker: backend-engineer
    instruction: Read the plan and propose short steps.
  - title: Verify the result
    baker: backend-engineer
    skills:
      - fsd-taste
---
Notes for people; nothing reads this body.
```

## Outputs and messages

There is no command, so there is no exit code. Texts, `<arquivo>` with `.md`:

- `Recipe <arquivo> is invalid: <reason>`
- `<reason>`: `name "<x>" differs from the file name`; `missing field <campo>`; `field <campo> has the wrong type`; `invalid file name`; `invalid YAML: <parser>`; `step <n>: Baker <baker> not found or invalid`.
- `Recipe <name>: skill <skill> is not installed (run fsd init, Install flow)`

## Edge cases

- `steps` empty or missing: invalid (`field steps has the wrong type` / `missing field steps`).
- Repeated step titles: allowed; the order is the identity.
- Step without `skills`: valid.
- Step without `title` or without `baker`: invalid, with the field (`missing field steps[<n>].baker`).
- Name with an uppercase letter or not a slug: invalid (`invalid file name`).
- A file that does not end in `.md`, and subfolders: ignored.
- `outdated` skill: resolved without a warning.

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | a Recipe is followed with a step whose Baker is missing or invalid | A4, A5 |
| N2 | fsd creates `bakery/cookbook/` or edits a Recipe | A7 |

## External behavior

None - no third party is relied on; a Recipe is a local file that the agent follows.

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

### A1 A valid Recipe is accepted

WHEN a Recipe has every required field, a `name` equal to its file name, valid Bakers and installed skills THEN the Recipe SHALL be accepted with no error and no warning.

Check: Create the `backend-engineer` Baker from the Bakers flavor and `bakery/cookbook/ship-feature.md` with the example, with the skills installed: no error and no warning.

### A2 A `name` different from the file name invalidates the Recipe

IF the `name` of a Recipe differs from its file name THEN the Recipe SHALL be reported as `Recipe <file> is invalid: name "<name>" differs from the file name` and ignored.

Check: Change `name` to `ship` in the `ship-feature.md` file: it prints `Recipe ship-feature.md is invalid: name "ship" differs from the file name` and the Recipe is ignored.

### A3 Empty or missing `steps` invalidates the Recipe

IF `steps` is missing or empty THEN the Recipe SHALL be reported as invalid, with `missing field steps` or `field steps has the wrong type`, and ignored.

Check: Remove `steps`: it prints `Recipe ship-feature.md is invalid: missing field steps`. With `steps: []`, it prints `field steps has the wrong type`.

### A4 A step with a Baker that does not exist invalidates the whole Recipe

IF the `baker` of a step names no Baker file THEN the whole Recipe SHALL be reported as `Recipe <file> is invalid: step <n>: Baker <baker> not found or invalid`, and none of its steps SHALL be followed.

Check: Change the `baker` of step 2 to `nobody`: it prints `Recipe ship-feature.md is invalid: step 2: Baker nobody not found or invalid` and nothing is followed.

### A5 A Baker that exists but is invalid has the same result

IF the `baker` of a step names an invalid Baker THEN the Recipe SHALL be reported as for a missing Baker: `step <n>: Baker <baker> not found or invalid`.

Check: Change the `name` of `backend-engineer.md` to `backend`: step 1 reports `step 1: Baker backend-engineer not found or invalid`.

### A6 A skill that is not installed is only a warning

IF a skill of a step is not installed THEN the Recipe SHALL stay valid and SHALL be reported as `Recipe <name>: skill <skill> is not installed (run fsd init, Install flow)`.

Check: Remove `fsd-taste` from `installed.json`: it prints `Recipe ship-feature: skill fsd-taste is not installed (run fsd init, Install flow)` and the Recipe stays valid.

### A7 The Install flow does not create `bakery/cookbook/`

WHEN the user confirms the Install flow in an empty project THEN fsd SHALL NOT create `bakery/cookbook/`.

Check: Confirm the Install flow in an empty project and run `ls -A bakery`: it lists `kitchen` and `bakers`, and not `cookbook`.
