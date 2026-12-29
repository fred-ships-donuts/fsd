# Skill catalog

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

The catalog lives in `src/skills/`, one folder per skill, in English.

```
src/skills/<nome>/SKILL.md   # + references/, scripts/, templates/, agents/
```

Examples: `fsd-flavor/`, `fsd-expediter/`. `fsd-expediter` is the way into a donut in `bakery/` (4.5): it finds the stage and calls the skill of that stage. `fsd-prep` plans the donut, `fsd-fry` makes each item of the Prep a task with `fsd fry add` and marks it with `start`/`done` through the commands (never edit the `status` or move folders by hand), and `fsd-taste` **asks for the user's confirmation before `fsd donut takeout <donut> --yes`**. `archive` is left to the user only. A folder in `src/skills/` without `SKILL.md` **is not part of the catalog** and is ignored by the CLI.

Rules:

- The skill identifier is the name of the folder `src/skills/<nome>`; it must be equal to the `name` in the `SKILL.md` frontmatter. The skill is installed as `<destino>/<nome>/`.
- Every `SKILL.md` has frontmatter with `name`, `description` and **`metadata.version`** (semver 2.0.0, pre-release accepted: `1.0.0`, `1.0.0-alpha.2`). A skill without a valid `metadata.version` is a catalog error.

  ```yaml
  ---
  name: fsd-flavor
  description: ...
  metadata:
    author: Frederico Jacobi
    version: "1.0.0-alpha.2"
  ---
  ```
- The catalog is read from the package itself (resolved relative to the module, through `import.meta.url`), never from the `cwd`.
- **Not copied** to the destination: `evals/` and `README.md` (at any level of the skill). Everything else (`references/`, `scripts/`, `templates/`, `agents/`) is copied as is.
- Changing the content of a skill **requires bumping `metadata.version`**, otherwise the installation does not see the change and does not do an `upgrade`.

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | an `evals/` folder or a `README.md` reaches an installed copy | A4 |

## External behavior

None - the catalog is a folder of the installed package.

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

### A1 Only folders with a SKILL.md, read from the package

The CLI SHALL take as the catalog only the folders of `src/skills/` that have a `SKILL.md`, read from the package itself (through `import.meta.url`), never from the `cwd`.

### A2 The skill name is its folder name

The `name` in the frontmatter of each `SKILL.md` SHALL equal the name of its folder, and the skill SHALL be installed as `<destino>/<nome>/`.

### A3 A skill without a valid version is an error

IF a `SKILL.md` has no valid `metadata.version` (semver 2.0.0, pre-release accepted) THEN the CLI SHALL print `skill <nome>: missing or invalid 'metadata.version' in SKILL.md` and exit 1.

### A4 evals and README stay out of the copy

WHEN a skill is installed THEN fsd SHALL copy it without `evals/` and `README.md`, at any level of the skill, and SHALL copy everything else as is.
