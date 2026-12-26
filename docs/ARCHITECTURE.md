# Code architecture

How the code in `src/cli/` is split, why, and where each new thing goes. (`docs/FSD-ARCHITECTURE.md` describes the product; the "Code layout" section below has the file tree.)

## Layers

```
fsd.ts ──► commands/ ──┐
                       ├──► engine/ ──► plan/ ──► core/
ui/ ────► wizard/ ─────┘
```

| Layer | Responsibility | May import |
|---|---|---|
| `core/` | Domain and disk: scopes and paths, catalog, registry, configuration, conflicts, journal reading, donut file format, reading and validating the Bakers in `bakery/bakers/` (`bakers.ts`), reading and validating the Recipes in `bakery/cookbook/` (`recipes.ts`), versions, npm. Read-only, except the atomic single-file writes (JSON and text) in `core/fs.ts` and the lock file in `core/lock.ts` (`.fsd/cache/lock`, `O_EXCL`). | `node:` and pure data-format libraries, each one isolated in a single module (today: `yaml`, only in `core/taskFiles.ts`) |
| `plan/` | Planners: they read the disk and return a `Plan` with what to do and the result for each skill. **They never write.** | `core/` |
| `engine/` | Runs a `Plan` in phases (6.9), with journal, undo and recovery. Every change with more than one operation goes through here; a single-file write only uses `core/fs.ts`. | `core/`, `plan/` |
| `commands/` | One file per CLI command: validates the input, calls the planner and the engine, prints and returns the exit code. | `core/`, `plan/`, `engine/` |
| `wizard/` | Wizard rules without React: steps, choices, what the screens show, running after the summary. | `core/`, `plan/`, `engine/` |
| `ui/` | Presentation only, in Ink: screens, components, header, cell art, terminal output. | `wizard/`; from `core/`, `plan/` and `engine/` only types and display-related code (`version`, `phases`, `formatResult`) |
| `fsd.ts` | Entry point: shortcuts (`args.ts`), commander and exit code. No rules. | `commands/` |

Rules:

1. **Dependencies only point down.** Nothing in `core/`, `plan/`, `engine/` or `wizard/` imports React, Ink or commander. `ui/` does not import from `commands/` (the exit codes are in `exitCodes.ts`, shared).
2. **Reading and writing are separate.** Whoever decides (`plan/`) does not write. Writing is done by `engine/` (several operations, with undo) or by the atomic writes in `core/fs.ts` (one file). What a layer needs to know about the disk to decide, and what the engine needs to check in the Verify phase (the conflicts, the journal of dead runs), lives in `core/`, so both use the same answer.
3. **One rule, one place.** Result text (`formatResult`), scopes with a registry (`installedScopes`), "this path is a link to that one" (`isLinkTo`), exit codes and the interface texts (`ui/labels.ts`) exist only once.
4. **Injectable dependencies at the edges.** The engine receives `Ops` (the file operations) and `now`; the commands receive `Io`, `Env` and the network/npm dependencies, with the real ones by default.

## Inside each layer

**`core/`**: `scope.ts` (where `.fsd/`, `bakery/` and the cache of each scope live), `fs.ts` (disk queries, `writeJsonAtomic`, `writeTextAtomic` and `updateTextFile`, which compares the content before writing), `semver.ts`, `catalog.ts`, `registry.ts`, `config.ts`, `claudeLink.ts`, `conflicts.ts`, `rule.ts` (the one rule installed with the skills: its text, its hash and what a run does to it, read-only), `codeFiles.ts` (which files are the code of a project, and the code id), `acceptedState.ts` (`accepted.json` of a donut), `runJournal.ts` (journal format and which runs are dead), `selfUpdate.ts`, `package.ts` (package root, name and version), `slug.ts` (donut and task name from the title), `donutFiles.ts` (format of `donut.yaml` and of the `fry/<NN>` tasks, and `freeName`, pure, the only one that imports `yaml`), `bakery.ts` (donuts in `bakery/`: locate, read and validate, the old layout told apart, read-only) and `migrate.ts` (what `fsd donut migrate` moves for each donut of the old layout, read-only).

**`plan/`**: `types.ts` (the `Plan`, its items and `emptyPlan`/`addItem`), `install.ts`, `uninstall.ts`, `link.ts`, `donut.ts` (`donut takeout|archive` and the declined Craving: decides the folder change and the new `donut.yaml`, or the refusal, pure).

**`engine/`**: `transactionRun.ts` is the generic core of a run (project lock, `core/lock.ts`, and recovery of dead runs, journal, `SIGINT`/`SIGTERM`, point of no return, Conclude, undo and phase events); each client provides its own Verify phase and the work between it and the `commit`, with its own phases, and decides what it writes (the skills client writes `installed.json`, the donuts client never does). `run.ts` is the skills client, with the five phases; `donutRun.ts` is the `donut takeout|archive` and declined-Craving client, with the `apply` phase (rewrites `donut.yaml`, and the Craving of a declined donut, creates the destination folder and moves the donut); `donutMigrate.ts` is the `donut migrate` client, one run per donut (moves every file, writes `donut.yaml` and removes the emptied Kitchen folder); `verify.ts` is the Verify phase of the skills; `transaction.ts` is the `Transaction` class, which writes to the journal (`schema: 2`, an ordered list of actions) **before** each change (`created` when copying, when bringing in a staging copy with `moveIn` and when linking; `createdDir` for created folders; `moved` when moving a real folder with `relocate`; `displaced` when displacing; `restore` when rewriting a text file with a backup copy and the expected content) and marks the point of no return (`commit`); `recovery.ts` undoes from the journal, from the last action to the first, with each undo able to run again without breaking anything, converts the old journal and does not touch a journal with a newer `schema`; `ops.ts` are the real operations.

**`commands/`**: `init.ts`, `update.ts`, `link.ts`, `donut.ts` (`fsd donut …` and `fsd fry …`: messages, `--json` of `list` and exit code); `guards.ts` (the checks shared by the commands that write outside the engine: `withTaskLock`, which takes the project lock and refuses when another run is in progress). An exception to the engine, like `config.json`: `donut new` and `fry add|start|done|skip` write a single file through `core/fs.ts` (`createTextFile`, `updateTextFile`), without a journal, inside the project lock (they refuse when another run is in progress); `skillPlans.ts` is what `update skill` and `link skill` have in common (scopes, running one plan per scope, report and exit code); `io.ts` is the output.

**`wizard/`**: `choices.ts` (what the user chose and the initial state), `steps.ts` (steps and progress, pure), `queries.ts` (catalog rows, installed, conflicts), `execute.ts` (build the request and the preferences, plan and run).

**`ui/`**:
- `run.ts` mounts Ink in the terminal (size as a property, synchronous resize, frame writer).
- `App.tsx` holds the state and the navigation between screens; it does not draw the steps.
- `screens/`: `Menu`, `Step` (body of each step and the summary), `Running`, `Result`.
- `components/`: `Header`, `Footer`, `Title`, `Pick`, `Conflicts`.
- `hero/`: the large menu header; `layout.ts` decides what fits (pure) and `Hero.tsx` composes and animates.
- `art/`: the figures as cell grids, without React: `donut.ts` (the hand-made 22 × 9 map), `words.ts` (the 3-line font), `snow.ts` (the sprinkles), `sextant.ts`, `cell.ts`.
- `terminal/`: `frameWriter.ts` (line diff, one write per frame) and `useTerminalSize.ts`.
- `layout.ts` (lines the header and footer take up), `labels.ts` (texts), `theme.ts` (palettes and symbols).

## Where something new goes

- **A new command**: `commands/<nome>.ts` with the function that returns the exit code, and one line in `fsd.ts`. If it changes the disk, a planner in `plan/` and the engine's `runPlan`.
- **A new install rule**: in the planner (`plan/`), never in the command or the screen.
- **A new wizard step**: `StepId` and `stepsFor` in `wizard/steps.ts`, the title in `ui/labels.ts`, the body in `ui/screens/Step.tsx`.
- **A visual change to the header**: `ui/art/` (pixels and colors) or `ui/hero/` (layout); nothing outside `ui/` changes.
- **Writing text in the engine**: `Transaction.writeTextFiles` (counterpart of `writeJsonFiles`: copies the original to `backup-<n>`, records a `restore` and only then writes through `Ops.writeText`, with `expected`). A change to the file in the meantime becomes `Stop('changed')` in `runTransaction`. Install uses it for the rule (`Plan.rule`, in the Apply phase; a removal displaces the file); `verifyPlan` only accepts `<raiz>/.claude/rules/versioning.md` outside `.fsd/` and `bakery/`.
- **A new file operation in the engine**: in `Ops` (`engine/ops.ts`), a new action in `core/runJournal.ts` and a method in `Transaction` that records it in the journal before doing it; the undo in `engine/recovery.ts`, idempotent.
- **A new run with undo** (like `donut takeout`): a client of `engine/transactionRun.ts`, with its own `verify` and its own `work`.

## Outside `src/`

Root: `README.md`, `CONTRIBUTING.md` and the npm and TypeScript files. Product documents in `docs/` (index in `docs/FSD-INDEX.md`); the tasks live in the GitHub issues and board. There is no physical file versioning (author decision of 2026-11-07): the history is git. Tests: see [Tests](#tests).

## Code layout

Layers, from the inside out. Each one only imports from those above it in the list; nothing from `core/` to `wizard/` knows React, Ink or commander. The detail (what lives where and why) is in `docs/ARCHITECTURE.md`.

```
src/
  cli/
    fsd.ts              # `fsd` bin: wires the commands to commander and sets the exit code; only loads ui/ inside `init`, through a dynamic import
    env.ts              # NODE_ENV=production before any import (React in development mode is slow)
    args.ts             # translation of the -u, -s and -f shortcuts to the long commands (pure)
    exitCodes.ts        # 0, 1 and 130
    core/               # domain and disk: read-only (the atomic JSON write is the exception, used by config and by the engine)
      package.ts        # package root, name and version
      scope.ts          # global and project scopes, paths (.fsd/, bakery/), base structure, scopes with a registry
      fs.ts             # disk queries (lstat, link points to, missing ancestors) and atomic write
      semver.ts         # version comparison and validation
      catalog.ts        # src/skills catalog: listSkills(), findSkill(), frontmatter, copy filter
      registry.ts       # installed.json: reading and state of a skill (4.4)
      config.ts         # config.json: theme, autoUpdate, updateSkills, lastUpdateCheck
      claudeLink.ts     # path of the .claude/skills/<nome> link and default target of the skill
      conflicts.ts      # skills with the same name that are not ours (6.2 rule 3)
      lock.ts           # the project lock `.fsd/cache/lock` (`O_EXCL`, pid): `acquireLock()`
      runJournal.ts     # the journal of a run (`schema: 2`), the dead runs and `liveRun()` (read-only)
      selfUpdate.ts     # check and update of the CLI itself (7)
      slug.ts           # slug of donut and task titles (4.5)
      bakery.ts         # donuts in bakery/ (read-only): paths, locate by slug, donut model, validate folder × status (4.5)
      donutFiles.ts     # donut file format: parse and serialize of donut.yaml and the fry/<NN> .yaml tasks, preserving the rest (4.5)
      migrate.ts        # what fsd donut migrate moves for each donut of the old layout (read-only)
      rule.ts           # the rule installed with the skills: text, hash and what a run does to it (4.2)
      codeFiles.ts      # the files that are the code of a project, and the code id
      acceptedState.ts  # accepted.json of a donut: the last state fsd check fry accepted
    plan/               # planners: read the disk and build a Plan; never write
      types.ts          # Plan, PlanItem, ActionResult, formatResult
      install.ts        # install and upgrade (6.2)
      uninstall.ts      # removal (6.8)
      link.ts           # `fsd link skill` (5.4)
      donut.ts          # donut transitions as pure functions: state + command → error or operations (5.5)
    engine/             # running a Plan in phases (6.9)
      transactionRun.ts # generic core: lock, journal, SIGINT/SIGTERM, commit, undo and phase events; receives verify and apply as functions
      run.ts            # the Verify, Prepare, Apply, Register and Conclude phases of the skills, client of transactionRun
      donutRun.ts       # `donut takeout`/`archive`, client of transactionRun (no skill registry)
      verify.ts         # the Verify phase (read-only)
      transaction.ts    # each change recorded in the journal before it is made
      recovery.ts       # undo from the journal and recover dead runs
      ops.ts            # file operations (copy, move, link, write), replaceable
    commands/           # one file per command
      init.ts           # validates TTY, applies auto-update and opens the wizard
      update.ts         # `fsd update` (CLI) and `fsd update skill [nome]`
      link.ts           # `fsd link skill [nome]`
      donut.ts          # `fsd donut …` and `fsd fry …` (5.5)
      skillPlans.ts     # what `update skill` and `link skill` share: scopes, run and report
      io.ts             # standard and error output
      guards.ts         # shared refusals, like `another fsd run is in progress` outside the engine (5.5)
    wizard/             # wizard rules, without React
      choices.ts        # what the user chose
      steps.ts          # steps of each flow and progress (6.2, 6.4)
      queries.ts        # what the screens show: catalog, installed, conflicts
      execute.ts        # plan and run after the summary is confirmed
    ui/                 # wizard (6), in Ink + TSX
      run.ts            # mounts the wizard in the terminal: size, synchronous resize, frame writer
      App.tsx           # state and navigation between screens
      screens/          # Menu, Step (body of each step and the summary), Running, Result
      components/       # Header, Footer, Title, Pick (scrolling list), Conflicts
      hero/             # the large menu header: layout.ts (pure) and Hero.tsx (drawing and sprinkles)
      art/              # figures in cells, without React: donut.ts, words.ts, snow.ts, sextant.ts, cell.ts
      terminal/         # frameWriter.ts (6.11) and useTerminalSize.ts
      layout.ts         # lines that the header and footer take up in the steps
      labels.ts         # texts of the steps, phases and conflict choices
      theme.ts          # themes and symbols (React context)
  skills/               # catalog (content, not code)
    <nome>/SKILL.md
```

- `engine/run.ts` runs the plans from `plan/` in phases and optionally receives the operations that can fail (copy, move, create the link, write registry and config) as a parameter, with the real ones by default. A failure can be injected through this point, without depending on file system permissions.
- The catalog logic lives in `core/catalog.ts`, the registry and configuration logic in `core/registry.ts`/`core/config.ts`, and the install, remove and link rules in `plan/`. The commands (`commands/`) and the wizard (`wizard/` and `ui/`) only consume these layers, without duplicating rules.
- The list of steps and the progress are pure functions (`wizard/steps.ts`), separate from rendering.
- `fsd.ts` imports `ui/` only inside `fsd init` (dynamic import), so `fsd -v`, `fsd -h` and `fsd update` do not pay the cost of React.

## Tests

Unit tests are a project rule (author decision of 2026-11-15, which replaces the removal of 2026-11-07 and the return of only `engine/` of 2026-11-09, #13), but only for what is relevant: deterministic code with risk. In: logic with branching, parsing and serialization, pure functions of `plan/`, state machines (allowed and forbidden transitions), undo and recovery, concurrency and locking, the disk edge cases and the output contract (exit code, `--json`, exact message). Out: agent behavior (the result varies), skill text (measured by evals, with `skill-creator`), art and layout (which also stay out of the coverage measure, R13 of the migration), code without branching and internal detail instead of behavior. Tool: `node:test` with `node:assert/strict`, no new dependency, file next to the module (`x.ts` → `x.test.ts`), `npm test`. Failures are injected through `Ops` (`engine/testkit.ts`), never through file system permissions. The how-to is in the `writing-unit-tests` skill (`team/agents/stuart/claude/skills/`). The list below is the reference for what is relevant per area.

- **Unit** (`node:test`): `listSkills`, `skillsTarget`, frontmatter reading, version comparison, `evals/` and `README.md` filter.
- **Registry and configuration**: `registry.ts` and `config.ts` (missing, unreadable and unknown-`schema` file; atomic write; states `not installed`, `up to date`, `outdated`, `missing`).
- **Actions**: `plan/install.ts` and `plan/uninstall.ts` with `HOME` and `cwd` pointing to temporary directories, checking the resulting tree on install, reinstall, `upgrade`, conflict (with and without authorization), project scope and removal.
- **Auto-update**: the decision to check (autoUpdate, 24 h interval, global install vs `npx`) as a pure function, without network.
- **Shortcuts**: `-u`, `-s` and `-f` are equivalent to `update`, `skill` and `--force`, as separate arguments and **in the order** `-u -s -f` (`fsd -u`, `fsd -u -s [nome]`, `fsd -u -s -f [nome]`, `fsd update -s [nome]`, `fsd -u skill [nome]`, `fsd update skill -f`, `fsd link -s -f [nome]`); `fsd -s` alone, `-f` without `skill`, a shortcut mixed with another command, shortcuts out of order (`-s -u`, `-f -s`) and grouped (`-us`, `-usf`) exit with 1.
- **`update skill`**: with temporary `HOME` and `cwd`, all skills, a single one, a name not installed, a name outside the catalog, up to date (`skip`) and `missing`; conflict without `--force` (original intact, message, exit 1, other skills processed), with `--force` and with `-f` (original replaced, our link), `--force` without a conflict (nothing changes) and a skill with `linked: false` (only the folder is updated, the link is not touched).
- **`link skill`**: without `nome` and with `nome`; a `linked: false` skill with a free path (creates the link and writes `linked: true`), with the original in place without `--force` (nothing changes, exit 1) and with `--force`/`-f` (replaces); already linked (`skip`); a name not installed; both scopes.
- **Conflicts step**: appears only when there is a conflict and changes the total number of steps; the three choices (`keep`, `unlinked`, `replace`) per conflict, the default `keep`, and the `unlinked` choice unavailable when the original is in `.fsd/skills/<nome>`; for each one, the resulting tree and the registry (`linked: false` when applicable); `Uninstall` of an `unlinked` skill does not touch the original.
- **Interruption**: with the wizard (`ink-testing-library`), `ctrl+c` at **each** step of the Install flow, including the summary before `enter`, and check that the disk stayed identical; then install normally in the same `HOME`/`cwd` and check the exact tree (rule 10): no error, no leftovers, no duplicated folder or link and no missing link; repeat the install and check that nothing changes.
- **Rollback**: injected failure (6.2 rule 9 and section 9) at each step (copy, create the link, register) on a new install, `upgrade` and `replace`: nothing from the attempt remains, the previous version and the original come back byte for byte, and no helper folder is left. **These tests do not depend on permissions or platform and are not skipped** as root, as another user or on Windows; a test is only skipped when not even the temporary fixture can be created.
- **Phases (6.9)**: an injected failure in each phase 1 to 4 undoes the whole run (including the skills that had already been applied), and after phase 4 nothing is undone; state that changes between the summary and the Verify phase; `ctrl+c`/`SIGTERM` between operations; `Uninstall` and `update skill` through the same phases; `fsd init` on open and the in-memory `lastUpdateCheck` do not create any file.
- **Recovery (rule 11 and 6.9)**: create by hand a `run-<id>/` with the journal of a dead run (and another of a live run) and check the recovery or the `another fsd run is in progress`. In both cases the `*.fsd-new-*` staging folder of the dead run also goes away, and the next attempt sees no false conflict.
- **Header (6.10 and 6.11)**: quality of the donut against the emoji at all heights, header layout in every window from 20 to 200 columns by 10 to 60 lines (35% ceiling), pixel fonts of the name, frame writer, wizard in small windows and resizing of the real program in tmux; the full list is in 6.10 and 6.11.
- **Wizard**: the bar calculation and the list of steps of both flows (with and without the Conflicts step) as pure functions. The components can be tested with `ink-testing-library`. The final validation is manual, in a real terminal.
- **Binary**: run `fsd`, `fsd -h`, `fsd --help`, `fsd -v`, `fsd --version`, `fsd foo`, `fsd init x` and `fsd init` without TTY and check output and exit code.
- **Catalog**: each skill has a `SKILL.md` with `name` equal to the directory and a valid semver `metadata.version` (pre-release included).

Acceptance criterion (old SPEC 12.27): The rollback tests run and pass for any user (including root) and platform, without depending on file system permissions.
