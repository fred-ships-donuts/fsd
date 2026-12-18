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

Examples: `fsd-flavor/`, `fsd-ui-approval/`, `fsd-nook-tasks/`. `fsd-nook-tasks` teaches the agent to work with the tasks in `nook/` (4.5): read `plan.md`, break the plan into steps with `fsd task step add`, mark each step with `start`/`done` through the commands (never edit the `status` or move folders by hand), and **ask for the user's confirmation before `fsd task done`**. `archive` is left to the user only. A folder in `src/skills/` without `SKILL.md` **is not part of the catalog** and is ignored by the CLI.

Rules:

- The skill identifier is the name of the folder `src/skills/<nome>`; it must be equal to the `name` in the `SKILL.md` frontmatter. The skill is installed as `<destino>/<nome>/`.
- Every `SKILL.md` has frontmatter with `name`, `description` and **`metadata.version`** (semver 2.0.0, pre-release accepted: `1.0.0`, `1.0.0-alpha.2`). A skill without a valid `metadata.version` is a catalog error.

  ```yaml
  ---
  name: fsd-ui-approval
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

## Acceptance

None
