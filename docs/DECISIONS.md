# Decisions

Decisions that came from `SPEC.md` §13 "Decididos" (#56). The text was translated to English (#405); section names of the old SPEC stay in Portuguese. Entries already described in a Flavor link to it; the Flavor is the current behavior, this file keeps when and why it was decided. New decisions are added at the top of their date with `fsd-issue decide`.

## 2026-12-11

- **Kitchen terms (Chef, 2026-12-11)**: the Oven is the execution environment where Recipes run and decides nothing; its runtime state stays in `.fsd/oven/`. The Expo is the coordinator: it reads the Tickets and calls the Jobs in the order of the Recipe, applying written rules only. The author is called the Chef. The kitchen calls are Call (the single message Ticket), Fire, Up and Heads up; Heard accepts an Answer; 86 is an issue closed without merge. See `GLOSSARY.md` (#375).

## 2026-11-07

- **Donuts in `bakery/` (2026-11-07)**: the agent does the work through the skills, and the CLI only organizes the files (the Oven stays conceptual in this version). Each donut is a folder with `prep.md` (spec and plan, `status` in the frontmatter) and `fry-NN-<slug>.yaml` steps with their own `status`. The name is the slug of the title, unique in `bakery/`. CLI commands move the donuts across bench → rack → fridge. The project's `.gitignore` only gets `.fsd/cache/` and `.fsd/logs/`. The first slice of the `bakery/` framework is this cycle (4.5, 5.5).
- **Donuts in `bakery/`, details (decided by the author on 2026-11-07, after the reviews by the Architect and the Node Typescript Developer)**: commands `fsd donut new|list|done|archive` and `fsd fry add|start|done|skip`; step status `pending | in_progress | done | skipped`, and a step that no longer makes sense is closed with `fry skip` (there is no `remove`); `donut takeout` requires the steps to be closed, without `--force`; donuts only in the project scope; `donut new` outside the project root (no `bakery/` or `.fsd/` in the `cwd`) only fails, without `--init`; no way back `rack → bench` (no `reopen`; a bug found later becomes a new donut); `yaml` dependency (eemeli/yaml); slug with a small map for `ß`, `æ`, `ø`, `ł`, `đ`, `œ`, `þ`; the `fsd-bakery-donuts` skill asks for confirmation before `done` and never archives; the steps do not appear in the wizard.

## Before 2026-11-07

- **Distribution**: npm, package `fred-ships-donuts`, command `fsd`; the catalog ships inside the package. Use through `npx -p fred-ships-donuts fsd init`. See `docs/spec/packaging/flavor.md`.
- **Commands**: single `fsd` binary with `init`, `update`, `update skill [nome]`, `-h`/`--help` and `-v`/`--version`, in `commander`. Shortcuts: `-u` = `update`, `-u -s [nome]` = `update skill [nome]`. `fsd` without arguments shows the help. Install and remove only in the wizard. See `docs/spec/commands/flavor.md`.
- **Updates**: `fsd update` updates the CLI; `fsd update skill [nome]` updates the skills; `fsd init` updates the CLI if `autoUpdate` is on; `updateSkills` makes `fsd update` also update the skills. `Install` already updates outdated skills. See `docs/spec/update/flavor.md`.
- **Catalog**: one folder per skill, `src/skills/<nome>/`, English only (#404). See `docs/spec/catalog/flavor.md`.
- **Version**: `metadata.version` in the frontmatter, semver with pre-release. See `docs/spec/catalog/flavor.md`.
- **Installed files**: without `evals/` or `README.md`. See `docs/spec/catalog/flavor.md`.
- **CLI data**: in `.fsd/` (global `~/.fsd`, project `./.fsd`), with `oven/`, `cache/` and `logs/`; the CLI is agnostic to agent services (there is no agent field or step); `fsd init` creates the base structure (4.2) when the Install flow is confirmed; `installed.json` is the source of truth and the CLI does not scan the Claude directory. See `docs/spec/state/flavor.md`.
- **Preferences**: `~/.fsd/config.json` with theme, `autoUpdate` and `updateSkills`. See `docs/spec/config/flavor.md`.
- **Replacing Clack with Ink**: the old draft used `@clack/prompts`, which does not offer a fixed screen with header, footer and progress bar on every screen (appendix A); that is why the interface was rewritten in Ink. See `docs/spec/wizard-screen/rise.md`.
- **Skill destination**: `.fsd/skills/<nome>` in both scopes (`~/.fsd/skills` and `./.fsd/skills`); the CLI creates `.claude/skills/<nome>` symbolic links to them. A link failure undoes the install of the skill; a skill with the same name is a conflict, with a choice between replacing and keeping the original. See `docs/spec/state/flavor.md`.
- **Interface**: no choice of symbols (single set); go back with `←`; in the Skills step everything starts checked, and the selection changes the total number of steps. See `docs/spec/wizard-screen/flavor.md`.
- **Catalog**: the old copy `fsd-padroes-codigo-csharp/` was deleted; only `src/skills/<nome>/` counts.
- **Interface**: Ink 8 with React >= 19.3, written in TSX (`jsx: react-jsx`), developed with `tsx`; pins Node >= 22. See `docs/spec/wizard-screen/flavor.md`. See `docs/spec/stack/rise.md`.
- **Wizard**: menu (Install, Remove, Exit); Install flow with scope, skills, conflicts (conditional), auto-update, theme and summary; Remove flow with scope, skills and summary; progress bar in the footer. See `docs/spec/wizard/flavor.md`.

## Pending (not decisions)

The "Pendente" items of the old §13 are tracked outside this file:

- Review of the spec (conflict, `--force`, interruption, tests): all decided; the record is in the git history of the removed `TASKS.md`, section "Pontos para a revisão da spec".
- Layout of the header and wizard screens: see `docs/spec/wizard-header/flavor.md` and `docs/spec/wizard-screen/flavor.md`.
- Next `bakery/` slices (Kitchen #20 (decided: `docs/spec/kitchen/flavor.md`), Cookbook #21 (decided: `docs/spec/cookbook/flavor.md`), Bakers #22 (decided: `docs/spec/bakers/flavor.md`); `donut archive` as the only path from `rack` to `fridge` #23): issues #20–#23.
- `update skill` scopes, `updateSkills` default, `fsd update` and the 24 h limit: issue #17.
- Publishing v1: issue #12.
