# Rise (TECH REVIEW): the-user-owns-versioning

- Stage: Rise
- Owner: Architect
- Size limit: 60 lines (body, without this header block)
- Source: flavor.md#acceptance — eleven items: a delivery closes without git, no text mentions versioning, weakened tests and old proofs are still refused

## Feasible

Yes with changes: git answers two questions today, "which test got weaker" and "did the code change after the proofs". Totals per file and one hash of the code answer both, with Node alone.

## Risks

- A program of the project writes a file of the code after the proofs (a log, a local database): the takeout refuses until the proofs run again. A project whose own proofs rewrite a file of the code never passes until that file goes to a generated or dot folder; the message names the file.
- Tests changed before the first task command, and tests already weak in a delivery that began on an older version, are in the starting point: it cannot know what came before it.
- Published packages carry whatever is in `dist/`, and `tsc` never deletes: old files that mention commits ship today. The build empties `dist/` first.
- The rule is text and the model commits alone in 1 of 15 runs: A4 measures it, and one commit keeps the delivery open (Q1).
- The scenarios in `src/evals/` ask for commits in some graders, and their project has no rule file: both change with the skills, or A4 measures the old behavior.
- In the global scope the rule loads in every project of the user, with or without a delivery: "on your own" leaves what the user asks for untouched.
- Whoever edits `accepted.json` and `donut.yaml` together defeats the comparison, as whoever edits `proofs.md` does today: these gates stop shortcuts, not forgery.
- Security: paths come from listing the project, never from a file; a link is hashed by its target text and never followed, so nothing outside is read. The accepted state holds counts and hashes, never code, so no secret of a file is copied. `--test-deleted` is compared as text and opens no path. No shell, dependency or permission is added.

## Must never

| # | Mechanism |
| --- | --- |
| N1 | `core/git.ts` and `core/gitignore.ts` are deleted; a test runs the whole delivery with a `git` first in `PATH` that records any call and fails |
| N2 | the takeout reads the approvals, the rows, the findings, the code id and the accepted state, never a commit; folders whose name starts with a dot are outside the id, so committing changes nothing |
| N3 | a test packs the product and searches the skills, the templates, the README, the help of each command and the messages of the checks for the words of A3, and every file of the package for the letters `git`; the rule is the only exception, and the license is not searched |
| N4 | the orders to commit leave the skills, the rule file enters through the text files a plan already writes (the slot the `.gitignore` leaves in `plan/install.ts` and `engine/verify.ts`), and A4 is measured before the delivery closes; the user chose to measure and not to lock (flavor.md Q1) |
| N5 | `takeoutProblems` receives the id calculated now and refuses when it differs from the `Code` line of `proofs.md` or the line is missing; `fsd check taste` hashes before and after the proofs, records the id of after, and fails when a file that existed before changed |
| N6 | `fryProblems` compares the code now with the accepted state in `fsd check fry` and in the takeout: the marks per file as a multiset (a second equal line is new), the assertions in total, less those of a file justified by `--test-deleted`; only `fsd check fry` writes a new state, and only with no problem. `fsd-taste` runs it after each fix |
| N7 | `donut.yaml` keeps `accepted: <hash of accepted.json>`: with it, a missing or different file is an error and never a new start. The first `fry add` or `fry start` writes both under the lock, the file first, before the status and before the `already in_progress` return |

## Landing

| Decision | Why it is one-way | How it lands |
| --- | --- | --- |
| No text the product delivers mentions git, commits or versioning, except the one rule (project) | every skill, message and document from now on follows it | the test of N3 runs in `npm test` |
| `bakery/bench/<donut>/accepted.json`: `{"schema": 1, "files": {"<path>": {"assertions": n, "marks": ["<hash>"]}}}`, marks hashed from the trimmed line, test files always, other files only with a suppression; and `accepted` in `donut.yaml` | donuts in progress carry it between versions | a new file with `schema`, an unknown one refused with a message; `donut.yaml` already ignores a key it does not know |
| `**Code**: <id>` in `proofs.md`: first 12 hex of the SHA-256 over `<path>\0<SHA-256 of the content>\n`, paths with `/`, sorted by bytes | an id written by one version is compared by another | replaces `**HEAD**` and `**Tree**`; an old file asks for `fsd check taste` |
| `.claude/rules/versioning.md`, its hash kept in `installed.json` | it is in the project of the user, who may edit it | written only when missing or equal to the hash kept; otherwise it is the user's |
| `--staged`, `--message` and `--message-file` leave; `--test-deleted` and `Closed: fixed - <test>` enter | people and agents type them | one release, `BREAKING` in the changelog |

## Discarded alternatives

- Keep a copy of the test files: it could copy secrets and grows with the project; counts and hashes are enough for the same refusals.
- Keep the state in `.fsd/cache/`: it is a cache people delete, and a delivery moved to another machine would lose its starting point.
- The rule as a sentence in the skills: it works only when the skill opens, and the user asked for a rule.
- Use git when it exists: two behaviors to test, and committing would change the result.

## Cold read

| Finding | Evidence | Resolution |
| --- | --- | --- |
| deleting `accepted.json` lets a weakened test be recorded as the start | flavor.md A9, `src/cli/core/fs.ts:160` | fixed - N7 keeps its hash in `donut.yaml`; flavor.md A8 has the refusal |
| a task already `in_progress` never gets a state | `src/cli/commands/donut.ts:373` | fixed - the state is written before that return; flavor.md A9 |
| code changed while the proofs run is accepted | `src/cli/commands/check.ts:136` | fixed - N5 hashes before and after; flavor.md A6 |
| nothing after the last task looks at the tests | `src/skills/fsd-taste/SKILL.md:48` | fixed - N6, the takeout compares too; flavor.md A7 |
| the Verifier and `fsd-coding` lose the diff | `src/skills/fsd-taste/SKILL.md:44` | fixed - the Verifier gets the Flavor, `proofs.md` and the files of the Prep's `## Files touched`; `fsd-coding` reads back the lines it changed |
| `fixed - <anything>` closes a finding | `src/cli/core/takeoutCheck.ts:126` | fixed - flavor.md A11, the name is searched in the test files |
| the depth of the generated folders is open | flavor.md#behavior | fixed - the root or beside `package.json`, `pyproject.toml`, `Cargo.toml`, `go.mod`, `pom.xml`, `build.gradle`, `composer.json` or `Gemfile` |
| marks and assertions are compared in two possible ways | `src/cli/core/fryCheck.ts:125` | fixed - N6 and the Landing: multiset, trimmed line, justified file left out |

## Open questions

None.
