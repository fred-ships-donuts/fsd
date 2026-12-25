# Rise (TECH REVIEW): expediter

- Stage: Rise
- Owner: Architect
- Size limit: 60 lines
- Source: flavor.md#acceptance — fsd approve writes a hashed approval, --approved checks it, the expediter runs the first broken stage

## Feasible

Yes with changes: one pure module (`src/cli/core/approval.ts`) hashes, parses and writes the line, and `isApproved` (`prepCheck.ts`) becomes `approvalState`; `FlavorProblem` gains an optional `file` so `report()` (`check.ts`) names the file a problem is in; every `check` subcommand in `fsd.ts` takes `[donut]`, and a kitchen listing joins `findDonut`.

## Risks

- Two writers hash differently and every approval reads as changed: the writer and every gate call the same `approvalSha(text)`.
- CRLF files or a trailing newline change the sha: the text is normalized to LF before hashing; nothing else is trimmed.
- The donut status in the `prep.md` frontmatter changes on takeout: the leading frontmatter is left out of the sha.
- The approval line lands inside a fenced block or in the body: it is written after the `- ` lines that follow the `# ` title, or right under the title when there are none (a Prep from `fsd donut new`); every old approval line outside fences is removed first.
- Re-approving loops: the structure check `fsd approve` runs ignores the file's own approval; plain `fsd check prep` judges only the Flavor's approval, the Prep's own sha is judged by `--approved` and `fsd check takeout`.
- A written line its own gate calls malformed: `fsd approve` refuses quotes and newlines in `--user` and newlines in `--why`, and parses the line it built before writing it.
- The expediter probes with a gate that writes: it reads only `fsd check <stage> --approved`, `fsd check rise`, `fsd check takeout` and `fsd donut list --json`; never `fsd check taste`.
- Old Flavors break: `APPROVED` keeps matching a line with no sha; only `--approved` asks for one.
- Optional donut picks the wrong one: it is inferred only when exactly one is in progress, never by recency.
- Security: `--user` and `--why` are untrusted text written into a markdown line; a newline or a `"` is refused so they cannot add lines or break the parse; nothing reaches a shell. The donut name passes `isSlug` before any path is joined, so no write leaves `bakery/`. Writes go through `writeTextAtomic`. No new dependency: `node:crypto`.

## Must never

| # | Mechanism |
| --- | --- |
| N1 | `fsd approve` validates `--user` before it reads the file and refuses without it (`src/cli/commands/approve.ts`); the skills stop writing the line by hand (A13) |
| N2 | `--approved` recomputes `approvalSha` of the file and compares it with the sha of the line (`approval.ts`), refusing a missing line, a line with no sha or a different sha |
| N3 | `isApproved` becomes `approvalState` (`approved`, `unhashed`, `missing`, `changed`); `riseProblems` and `prepProblems` stop on a `changed` Flavor, `takeoutProblems` on a Flavor or Prep `changed` or `unhashed`, each problem with its `file` |
| N4 | `APPROVED` and the Verdict pattern accept the sha as an optional suffix; a test runs `fsd check flavor` on every `docs/spec/*/flavor.md` approved before |
| N5 | `fsd-expediter` holds one ordered table and the rule "run the first row whose condition fails, then read the table again"; a test checks the order of the rows in `SKILL.md` |
| N6 | the Craving row of `fsd-expediter` stops the drive on a `not now` or `do not build` Verdict; a test checks the rule in `SKILL.md` |

## Landing

| Decision | Why it is one-way | How it lands |
| --- | --- | --- |
| the line suffix ` - sha: <12 hex>` | every approved document and every gate reads it | added as an optional suffix to the existing patterns |
| what the sha covers (LF text, no frontmatter, no approval lines) | changing it turns every approval into `changed` | one function, `approvalSha`, with a test that pins a known sha |
| the command name `fsd approve` | skills and users type it | documented in the README and in the three stage skills |

## Discarded alternatives

- `fsd check --structure <stage>` and `--approval <stage>` as two modes: the approval would pass on a broken structure, and the Rise has no approval.
- A sidecar file (`.fsd/approvals.json`): invisible in the document and lost when the donut folder moves.
- The git commit sha: `bakery/` may be untracked, and a commit says nothing about one file.
- A `fsd donut next` command: the user chose the skill to read the stage from the existing gates.

## Cold read

| Finding | Evidence | Resolution |
| --- | --- | --- |
| re-approving an edited Prep loops on its own stale sha | flavor.md#behavior items 1 and 3 | fixed - approve ignores the file's own approval; plain check prep judges only the Flavor |
| a stale Flavor is blamed on `prep.md` by `report()` | `src/cli/commands/check.ts:194` | fixed - `FlavorProblem.file`, named in Feasible |
| gate hints and templates still tell the agent to write the line | `src/cli/core/prepCheck.ts:12`, `src/cli/core/takeoutCheck.ts:77` | fixed - A13 covers hints and templates; takeout refuses an approval with no sha |
| a declined Craving passes its gate and the drive goes on | `src/cli/core/cravingCheck.ts:15` | fixed - Behavior 5, A12, N6 |
| Fry and Taste have no closing gate; `check taste` writes | `src/cli/commands/check.ts:79` | fixed - Fry by `donut list --json`, Taste by `check takeout`; never probe with `check taste` |
| kitchen-only donuts stay in progress forever | `src/cli/core/bakery.ts:20` | fixed - a declined Verdict leaves progress; several in progress stop the command by design (A11) |
| no header `- ` lines in a new Prep | `src/cli/core/donutFiles.ts:216` | fixed - right under the `# ` title |
| `”` in the words passes and the line is malformed | `src/cli/core/flavorCheck.ts:49` | fixed - quotes and newlines refused; the built line is parsed before writing |

## Open questions

None.
