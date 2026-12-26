# 🍩 FSD Directory Structure

This document details the directories that FSD uses in a project. The conceptual model is in `FSD-ARCHITECTURE.md`; the index is `FSD-INDEX.md`.

```text
my-project/
├── bakery/                  # User-facing workspace
│   ├── kitchen/           # Project rules, settings, context and decisions
│   ├── bench/             # Active donuts (status: planning or in_progress)
│   │   └── <slug>/        # donut.yaml and every document of the delivery, tasks in fry/
│   ├── cookbook/          # Recipes (declarative workflows)
│   ├── bakers/            # Specialized AI workers (and craft)
│   ├── rack/           # Finished Donuts (status: done)
│   └── fridge/            # Cold storage archive (status: archived or declined)
│
└── .fsd/                  # Internal system and execution state
    ├── oven/              # Runtime state of the Oven (execution environment)
    ├── cache/             # Internal caches
    └── logs/              # Execution logs
```

## Directories

| Directory | Function | Written by |
|---|---|---|
| `bakery/kitchen/` | Project rules, settings, context and the project decisions | User; the agent appends to `decisions.md` |
| `bakery/bench/` | Donut folders being worked on, from `fsd donut new` | FSD and the agent |
| `bakery/cookbook/` | Recipes (workflows; format: `docs/spec/cookbook/flavor.md`) | User |
| `bakery/bakers/` | Baker definitions and craft metadata (format: `docs/spec/bakers/flavor.md`) | User |
| `bakery/rack/` | Finished donut folders and Donuts | FSD |
| `bakery/fridge/` | Archived donut folders | On user request |
| `.fsd/oven/` | Runtime state of the Oven | FSD |
| `.fsd/cache/` | Caches | FSD |
| `.fsd/logs/` | Execution logs | FSD |

`.fsd/` also holds the CLI data files: `installed.json` (global and project) and `config.json` (global only).

## Donut lifecycle

The `status` of a donut is a field of its `donut.yaml`. Bench, Rack and Fridge hold donut **folders**; they do not store logs or execution state.

A donut is one folder named after its slug, from its first step to the fridge (`bakery/bench/donut-folder/flavor.md`):

```text
bakery/bench/login-oauth/
  donut.yaml         # title and status of the donut
  craving.md         # the documents of the chain, one per stage
  flavor.md
  rise.md
  prep.md
  decisions.md       # the Rise decisions of this donut
  fry/
    01-schema.yaml   # a task, with its own status
    02-endpoint.yaml
  proofs.md
  taste.md
```

```text
bakery/bench/ (planning → in_progress)  →  bakery/rack/ (done)  →  bakery/fridge/ (archived, on user request)
bakery/bench/ (planning)  →  bakery/fridge/ (declined, when the Craving is declined)
```

`fsd donut new` creates the folder with only `donut.yaml` (`planning`); `fsd approve prep` sets `in_progress`; `fsd donut discard <donut> --yes` removes a donut of the bench. `fsd donut migrate` moves a project of the old layout (Kitchen folders per delivery, a `prep.md` frontmatter, `fry-NN-<slug>.yaml` at the folder root) to this one; until then every other command refuses such a donut.

## Document chain

The six documents of a delivery (names in `GLOSSARY.md`). `<donut>` is the delivery slug, with the same rules as a donut slug (SPEC 4.5, ver `docs/spec/MAP.md`). Every document lives in the donut folder and moves with it from `bench/` to `rack/` and `fridge/`.

| Document | Path | Written by |
|---|---|---|
| Craving (PRD) | `bakery/bench/<donut>/craving.md` | User / PM |
| Flavor (SPEC) | `bakery/bench/<donut>/flavor.md` | User / PM |
| Rise (TECH REVIEW) | `bakery/bench/<donut>/rise.md` | Architect |
| Prep (PLAN) | `bakery/bench/<donut>/prep.md` (the donut plan) | Architect |
| Fry (TASK) | `bakery/bench/<donut>/fry/<NN>-<slug>.yaml` | Dev |
| Taste (QA REVIEW) | `bakery/bench/<donut>/taste.md` | QA |

The four loose files directly under `kitchen/` (`rules.md`, `settings.md`, `context.md` and `decisions.md`, the `AD-<NNN>` project decisions the agent appends) are defined in `docs/spec/kitchen/flavor.md`. A Rise decision goes to the donut's own `decisions.md`; only one marked `(project)` and accepted by the user also goes to `kitchen/decisions.md`.

Outside `bakery/` (this repository's own team flow, not the product): the Craving is the GitHub issue; Prep and Rise are the Architect handoff comment; tasks are the tasks of the PR; Taste is the QA verification comment on the PR. For now the Flavor is in `docs/spec/<slug>/flavor.md` (see `docs/spec/MAP.md`).

## Created by `fsd init`

When the Install flow is confirmed, the CLI creates only the base structure: `bakery/kitchen/`, `bakery/bakers/` and `.fsd/oven/`, `.fsd/cache/`, `.fsd/logs/` (in `~` for the global scope). `bench/`, `cookbook/`, `rack/` and `fridge/` are not created by `init`. `fsd update skill` never creates the structure.

## Open decisions (author)

None. (Recipe format: `docs/spec/cookbook/flavor.md`; the Dough has no file in the project, the project's own principles are `bakery/kitchen/rules.md`.)

## Decided (2026-11-07)

- **Donut format** (SPEC 4.5, ver `docs/spec/MAP.md`; one folder per donut since `bakery/bench/donut-folder/flavor.md`): a folder with `donut.yaml`, the stage documents and `fry/<NN>-<slug>.yaml` tasks. The donut `status` is in `donut.yaml` (`planning`, `in_progress`, `done`, `archived`, `declined`); the task `status` is `pending`, `in_progress`, `done` or `skipped`.
- **The rule** (`docs/spec/state/flavor.md`): the skills come with `.claude/rules/versioning.md`; fsd touches no other file outside `.fsd/`, `bakery/` and `.claude/skills/`.
- **Who moves `rack` to `fridge`**: only `fsd donut archive`, run by the user; the agent never does.
