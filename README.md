# fsd — Fred Ships Donuts

CLI to install, update and remove the Claude Code skills by Frederico Jacobi.

## Use

```bash
npx -p fred-ships-donuts fsd init      # or: npm i -g fred-ships-donuts && fsd init
```

| Command | What it does |
|---|---|
| `fsd init` | Opens the interactive wizard (install and uninstall skills, scope, theme, updates). Needs a terminal. |
| `fsd update`, `fsd -u` | Updates the fsd CLI itself (global installs only). |
| `fsd update skill [name]`, `fsd update -s [name]`, `fsd -u -s [name]` | Updates the installed skills (all, or only `name`). A skill of the same name that is in the way is kept and reported (exit 1). |
| `fsd update skill [name] --force`, `... -f`, `fsd -u -s -f [name]` | The same, replacing the original that is in the way. |
| `fsd install skill [name...] [--global] [--force]` | Installs skills of the catalog (all, or only the names) without the wizard, in the project or with `--global` in `~`. |
| `fsd remove skill <name...> [--global]` | Removes installed skills without the wizard. |
| `fsd list skill [--json]` | Lists the catalog with each skill's state in the global and the project scope. |
| `fsd link skill [name]`, `fsd link -s [name]` | Links installed skills that have no link in `.claude/skills` (for example, those installed with "keep the original"). Add `--force` / `-f` to replace the original that is in the way. |
| `fsd donut new "<title>"` | The first step of a delivery: creates the donut folder `bakery/bench/<donut>/` with only a `donut.yaml` (`status: planning`). |
| `fsd donut list [--all] [--json]` | Lists the donuts of `bench` and `rack` (`--all` adds `fridge`): slug, status and closed/total tasks. `--json` prints one object for agents. |
| `fsd fry add <donut> "<title>" [--description <text>]` | Adds the next task (`fry/<NN>-<slug>.yaml`, `status: pending`). |
| `fsd fry start\|done\|skip <donut> <n>` | Sets a task to `in_progress`, `done` or `skipped`. |
| `fsd approve <craving\|flavor\|rise\|prep> [donut]` | Writes the user's approval (`--verdict` and `--why` for the Craving) with the sha of the file, after the stage's structure check. The stage before must be closed. |
| `fsd check <craving\|flavor\|rise\|prep> [donut] --approved` | Checks the stage and requires the user's approval with a sha equal to the file now. `[donut]` is optional in `fsd approve` and the stage checks when only one donut is in progress. |
| `fsd donut takeout <donut> [--yes]` | Needs the Prep approved, every task closed and `fsd check takeout` with no problem; with `--yes`, sets `status: done` and moves the folder to `bakery/rack/`. Without it, it only checks and says what it would move. |
| `fsd donut archive <donut>` | Only for a donut in `rack`; sets `status: archived` and moves the folder to `bakery/fridge/`. |
| `fsd donut discard <donut> [--yes]` | Removes a donut of `bench`, whole; without `--yes` it only says what it would remove. |
| `fsd donut migrate` | Moves every donut of the old layout (Kitchen folders, a `prep.md` frontmatter, `fry-NN-<slug>.yaml` at the root) to one folder per donut; a donut that cannot move is undone and named. |
| `fsd -h`, `--help` | Help (also shown when run with no arguments). |
| `fsd -v`, `--version` | Version. |

Shortcuts: `-u` = `update`, `-s` = `skill`, `-f` = `--force`. Each is its own argument, in this order (`fsd -u -s -f name`); grouped (`-usf`) or out-of-order shortcuts are usage errors.

Skills go to `~/.fsd/skills` (global) or `./.fsd/skills` (local), and a symbolic link in `~/.claude/skills` (or `./.claude/skills`) lets Claude Code find them. If a skill of the same name already exists, the wizard asks what to do: keep the original and skip ours (default), install ours and keep the original (not linked; link it later with `fsd link skill`), or replace the original. After you confirm, the install runs in phases (verify, prepare, apply, register, conclude); if anything fails or you press `ctrl+c`, everything done is undone. What was installed is recorded in `.fsd/installed.json` of the scope; the install flow also creates the base `bakery/` and `.fsd/` structure (see `docs/FSD-DIRECTORY-STRUCTURE.md`).

## Donuts

Donuts live in the project only (`bakery/bench`, `bakery/rack`, `bakery/fridge`), so run `fsd donut` from the project root. A donut is a folder:

```text
bakery/bench/login-oauth/
  donut.yaml         # title and status (planning|in_progress|done|archived|declined)
  craving.md         # the documents of the delivery: craving, flavor, rise, prep, taste
  prep.md
  fry/
    01-schema.yaml   # a task: title, status (pending|in_progress|done|skipped), optional description
    02-endpoint.yaml
```

The skills (installed by the wizard) are what lets Claude Code work a donut through these commands: the agent does the work, and the CLI only creates, reads, changes status and moves files. Only `fsd donut archive`, run by you, moves a donut from `rack` to `fridge`. The skill `fsd-expediter` drives a whole delivery: it finds the first broken stage of the chain (Craving, Flavor, Rise, Prep, Fry, Taste, Takeout) from the files and the `fsd check` gates, runs the skill of that stage and stops at each of your decisions.

The Install flow also writes one rule for the agent in `.claude/rules/`. It leaves with the last skill, and a rule you edited is never changed.

## Development

```bash
npm install
npm run dev -- --help   # runs src/cli/fsd.ts with tsx
npm run build           # tsc to dist/
```

Documentation starts at [`docs/FSD-INDEX.md`](docs/FSD-INDEX.md); behavior is specified in [`docs/spec/MAP.md`](docs/spec/MAP.md).
