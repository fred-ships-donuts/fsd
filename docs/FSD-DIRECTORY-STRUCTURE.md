# 🍩 FSD Directory Structure

This document details the directories that FSD uses in a project. The conceptual model is in `FSD-ARCHITECTURE.md`; the index is `FSD-INDEX.md`.

```text
my-project/
├── bakery/                  # User-facing workspace
│   ├── kitchen/           # Configuration, rules and project context
│   │   └── <slug>/        # Per-delivery preparation: craving.md, flavor.md, rise.md
│   ├── bench/             # Active donuts (status: in_progress)
│   │   └── <slug>/        # prep.md, fry-NN-<slug>.yaml tasks, taste.md
│   ├── cookbook/          # Recipes (declarative workflows)
│   ├── bakers/            # Specialized AI workers (and craft)
│   ├── rack/           # Finished Donuts (status: done)
│   └── fridge/            # Cold storage archive
│
└── .fsd/                  # Internal system and execution state
    ├── oven/              # Runtime state of the Oven (execution environment)
    ├── cache/             # Internal caches
    └── logs/              # Execution logs
```

## Directories

| Directory | Function | Written by |
|---|---|---|
| `bakery/kitchen/` | Project rules, settings, context and decisions; per-delivery preparation documents | User; the agent writes the per-delivery documents and appends to `decisions.md` |
| `bakery/bench/` | Donut folders being worked on | User |
| `bakery/cookbook/` | Recipes (workflows; format: `docs/spec/cookbook/flavor.md`) | User |
| `bakery/bakers/` | Baker definitions and craft metadata (format: `docs/spec/bakers/flavor.md`) | User |
| `bakery/rack/` | Finished donut folders and Donuts | FSD |
| `bakery/fridge/` | Archived donut folders | On user request |
| `.fsd/oven/` | Runtime state of the Oven | FSD |
| `.fsd/cache/` | Caches | FSD |
| `.fsd/logs/` | Execution logs | FSD |

`.fsd/` also holds the CLI data files: `installed.json` (global and project) and `config.json` (global only).

## Donut lifecycle

The `status` of a donut is a field in the donut file itself. Bench, Rack and Fridge hold donut **folders**; they do not store logs or execution state.

A donut is a folder named after its slug (SPEC 4.5, ver `docs/spec/MAP.md`):

```text
bakery/bench/login-oauth/
  prep.md            # status of the donut in the frontmatter
  01-schema.yaml     # a task, with its own status
  02-endpoint.yaml
```

```text
bakery/bench/ (in_progress)  →  bakery/rack/ (done)  →  bakery/fridge/ (archived, on user request)
```

## Document chain

The six documents of a delivery (names in `GLOSSARY.md`). `<donut>` is the delivery slug, with the same rules as a donut slug (SPEC 4.5, ver `docs/spec/MAP.md`). The shared slug is the link between `kitchen/<donut>/` and `bench/<donut>/`.

| Document | Path | Written by |
|---|---|---|
| Craving (PRD) | `bakery/kitchen/<donut>/craving.md` | User / PM |
| Flavor (SPEC) | `bakery/kitchen/<donut>/flavor.md` | User / PM |
| Rise (TECH REVIEW) | `bakery/kitchen/<donut>/rise.md` | Architect |
| Prep (PLAN) | `bakery/bench/<donut>/prep.md` (the donut plan) | Architect |
| Fry (TASK) | `bakery/bench/<donut>/fry-NN-<slug>.yaml` | Dev |
| Taste (QA REVIEW) | `bakery/bench/<donut>/taste.md` | QA |

Craving, Flavor and Rise are preparation, so they live in `kitchen/`. Prep, task and Taste belong to the donut folder and move with it from `bench/` to `rack/` and `fridge/`.

The four loose files directly under `kitchen/` (`rules.md`, `settings.md`, `context.md` and `decisions.md`, the `AD-<NNN>` decisions the agent appends) are defined in `docs/spec/kitchen/flavor.md`.

`kitchen/<donut>/` is created when the user writes a Craving, not by `fsd init`, and it is not part of the slug-uniqueness check of `fsd donut new` (bench, rack and fridge only).

Outside `bakery/` (this repository's own team flow, not the product): the Craving is the GitHub issue; Prep and Rise are the Architect handoff comment; tasks are the tasks of the PR; Taste is the QA verification comment on the PR. For now the Flavor is in `docs/spec/<slug>/flavor.md` (see `docs/spec/MAP.md`).

## Created by `fsd init`

When the Install flow is confirmed, the CLI creates only the base structure: `bakery/kitchen/`, `bakery/bakers/` and `.fsd/oven/`, `.fsd/cache/`, `.fsd/logs/` (in `~` for the global scope). `bench/`, `cookbook/`, `rack/` and `fridge/` are not created by `init`. `fsd update skill` never creates the structure.

## Open decisions (author)

None. (Recipe format: `docs/spec/cookbook/flavor.md`; the Dough has no file in the project, the project's own principles are `bakery/kitchen/rules.md`.)

## Decided (2026-11-07)

- **Donut format** (SPEC 4.5, ver `docs/spec/MAP.md`): a folder with `prep.md` and `fry-NN-<slug>.yaml` tasks. The donut `status` is in the `prep.md` frontmatter (`in_progress`, `done`, `archived`); the task `status` is `pending`, `in_progress`, `done` or `skipped`.
- **`.gitignore`** (SPEC 4.2, ver `docs/spec/MAP.md`): the Install flow adds `.fsd/cache/` and `.fsd/logs/` in the project scope.
- **Who moves `rack` to `fridge`**: only `fsd donut archive`, run by the user; the agent never does.
