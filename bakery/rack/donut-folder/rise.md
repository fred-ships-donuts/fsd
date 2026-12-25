# Rise (TECH REVIEW): donut-folder

- Stage: Rise
- Owner: Architect
- Size limit: 60 lines
- Source: flavor.md#acceptance — one folder per donut from fsd donut new to the fridge, status in donut.yaml, migrate for the old layout

## Feasible

Yes with changes: `stagePath(env, donut, file)` (`src/cli/core/bakery.ts`) replaces every `join(root, 'kitchen', name, …)` in `approve.ts` and `check.ts`; a `donut.yaml` model in `donutFiles.ts` replaces the `prep.md` frontmatter, and `DIR_STATUS` becomes a set per folder (`bench`: planning, in_progress; `rack`: done; `fridge`: archived, declined); `readTasks` reads `fry/`; `oldLayout(env, slug)` runs first in `readDonut` and `listDonuts`, which also scan `bakery/kitchen/`; migrate and the declined Craving run as engine transactions (`transactionRun.ts`), so `approve craving` becomes async.

## Risks

- `donut takeout` of a `planning` donut with no Frys passes `openTasks` (`src/cli/plan/donut.ts:99`): the move plan refuses any status but `in_progress`.
- The Prep sha changes when the frontmatter leaves `prep.md`: migrate strips it with the `approvalSha` pattern (`approval.ts:17`), recomputes the sha and stops the donut if it differs; a test pins a sha across migrate.
- A Kitchen folder left after migrate (a dot-file, a sub-folder, a link): migrate moves dot-files too; a sub-folder or a link stops that donut, undone.
- `donutsInProgress` (`bakery.ts:147`) reads Kitchen folders and the Verdict: it becomes the bench donuts in `planning` or `in_progress`.
- Every stage skill writes or reads the old paths: `fsd-craving`, `fsd-flavor`, `fsd-rise` (steps 3 and 8), `fsd-prep`, `fsd-fry`, `fsd-taste`, `fsd-expediter` (runs `fsd donut new` first, for a new delivery) and `fsd-bakery-donuts` (`schema: 2`) change in the same delivery; their evals run with the author's permission.
- This donut is built in the old layout: the first Prep item lands the new reader, A12 and migrate together, and migrate moves this donut right after it.
- Security: the donut name passes `isSlug` before any path is joined; migrate reads only slug folders of `bakery/kitchen/`, refuses links and writes only under `bakery/`; discard removes only a real folder under `bakery/bench/`; no new dependency (`yaml` is in use).

## Must never

| # | Mechanism |
| --- | --- |
| N1 | `discard` joins `bakery/bench/<slug>` after `isSlug`, refuses a link or a `realpath` outside `bakery/bench/`, and removes only that folder (`src/cli/commands/donut.ts`) |
| N2 | migrate plans every destination first; `freeName(path)` (`donutFiles.ts`, tested) returns the first free `-<n>` from `-2` before the extension |
| N3 | one transaction per donut moves every entry and removes the Kitchen folder only when it is empty; `locateDonut` counts `bakery/kitchen/` too, so a slug left in two places is invalid |
| N4 | migrate lists only slug folders of `bakery/kitchen/` and never opens `decisions.md`; a test compares its bytes before and after |

## Landing

| Decision | Why it is one-way | How it lands |
| --- | --- | --- |
| the layout `bakery/<dir>/<donut>/` with `donut.yaml` and `fry/<NN>-<slug>.yaml` (project) | every skill, gate and user reads it | `fsd donut migrate`; A12 names it |
| `donut.yaml` fields `title`, `status`, `createdAt`, `updatedAt` (project) | the CLI and the skills parse it | one parser in `donutFiles.ts`, unknown fields kept |
| `donut list --json` `schema: 2`; an old-layout donut has `dir: "kitchen"`, `status: null`, `invalid` (project) | agents parse it | one bump, read by `fsd-bakery-donuts` |
| the verdict word `bake` (project) | Cravings and the skills write it | `build` still read as `bake` |
| `(project)` closes the Decision cell; a donut's `AD-<NNN>` is local, a promoted one takes the next Kitchen number and its local entry gains `- Project: AD-<NNN>`; `Donut:` names `<donut>/rise.md#landing`, found by slug (project) | `fsd-rise` step 8 writes it, the Prep reads it | the old `kitchen/<slug>/` pointers resolve by slug, so N4 holds |

## Discarded alternatives

- Status kept in the `prep.md` frontmatter: a donut has no Prep until the Prep stage.
- A Kitchen folder kept until the Prep: two places per donut, the bug this fixes.
- Migrating silently on any command: it moves files the user did not ask to move.
- A symlink from `bakery/kitchen/<slug>` to the bench: the CLI refuses links everywhere.

## Cold read

| Finding | Evidence | Resolution |
| --- | --- | --- |
| `fsd-craving`, `fsd-flavor` and `fsd-rise` still create Kitchen folders, so A12 blocks every new delivery | `src/skills/fsd-craving/SKILL.md:36`, `src/skills/fsd-flavor/SKILL.md:30` | fixed - every stage skill listed in Risks |
| A12 has no mechanism; a Kitchen-only slug is not listed | `src/cli/core/bakery.ts:22,304` | fixed - `oldLayout` first, kitchen scanned, `dir: "kitchen"` in Landing |
| this donut's own gates break mid-build | `src/cli/commands/donut.ts:150` | fixed - first Prep item lands reader, A12 and migrate together |
| N3 relies on `findDonut`, which never looks at the Kitchen; leftovers undecided | `src/cli/core/bakery.ts:98,275` | fixed - kitchen in `locateDonut`, dot-files moved, sub-folder or link stops the donut |
| migrate failure output undecided | flavor.md#outputs-and-messages | escalated - user: "use `not migrated <donut>: <reason>`"; A14 |
| the Prep sha depends on which frontmatter pattern migrate strips | `src/cli/core/approval.ts:17`, `src/cli/core/donutFiles.ts:52` | fixed - the `approvalSha` pattern, sha recomputed |
| migrate breaks the `Donut:` pointers; `(project)` and numbering undefined | `bakery/kitchen/decisions.md`, `src/cli/core/riseCheck.ts:18` | fixed - Landing row 5 |
| declined move half-applied; re-approving a fridge Craving undecided | `src/cli/commands/approve.ts:106,153` | escalated - user: "faca o recomendado"; A4 |
| takeout of a `planning` donut: refusal message undecided | `src/cli/plan/donut.ts:98` | escalated - user: "concordo"; A13 |
| `donut new --json` changes `path` within `schema: 1` | `src/cli/commands/donut.ts:128` | contested - `docs/spec/donut/flavor.md:39` defines `path` as the text the line prints after `created ` |

## Open questions

None.
