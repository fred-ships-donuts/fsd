# Contributing to fsd

The project's workflow follows the GitHub model: **issue → branch → pull request → merge**. `develop` is the team's integration branch and the repository's default branch: every issue branch starts from it and every PR goes back to it. `main` receives only the `develop → main` PR, merged by the author. The product design lives in [`docs/spec/MAP.md`](docs/spec/MAP.md); what to do, why, and its current state live in the issues.

## Roles

| Role | Who | GitHub account | What they do |
|---|---|---|---|
| Author | Frederico Jacobi | `fredericojacobi` | Owns the product and is the only one who merges into `main`. The agents do not interact with him: what he writes on GitHub on his own counts, and Kevin decides in his place. |
| Product Manager | Kevin (agent) | `fsd-kevin[bot]` | Maintains issues, milestones, labels and the Project; decides product, scope and acceptance and records the decision in the issue; maintains `docs/spec/`, `docs/DECISIONS.md` and this file. Reviews Mel's and Bob's PRs for scope and acceptance. |
| Architect | Mel (agent) | `fsd-mel[bot]` | Prepares each issue for development (**Arquiteto: passagem** comment) and reviews the code of the PRs. Maintains `docs/ARCHITECTURE.md`. |
| Developer | Stuart (agent) | `fsd-stuart[bot]` | Implements the issue in a branch, opens the PR and answers the reviews. |
| QA | Bob (agent) | `fsd-bob[bot]` | Verifies the PR by running the real app against the issue's acceptance. Approves or requests changes, and opens a bug issue for whatever is out of scope. Does not fix code. |

Each agent is a GitHub App with its own account. Comments, reviews and commits are signed by whoever made them, so they do not start with the role name. Two markers remain:
- the title **Arquiteto: passagem** on the handoff;
- the prefix `Decision (PM, <YYYY-MM-DD>): …` when Kevin records a decision (`fsd-issue decide`).

Nobody approves their own PR.

## 1. Issue

All work starts in an issue: a donut, a bug, an idea, a pending decision.

- **Body**: what to do, why, how to verify (acceptance) and the references to `docs/spec/MAP.md`. A donut is complete in the issue body.
- **Comments**: the discussion and the decisions. A decision becomes a `Decision (PM, <data>): …` comment, via `fsd-issue decide`. If it changes the design, `docs/spec/` (or `docs/DECISIONS.md`) is updated in the same PR that implements the change, or in a documentation PR.
- **Labels**:
  - `area:*` gives the part of the product;
  - `size:S|M|L` gives the estimate;
  - `decision` marks what needs a decision from Kevin before it becomes a donut (#39 and #40 are reserved by the author and stay in the Backlog, untouched);
  - `bug` marks a defect.
- **Milestone**: the phase, for example [Fase 6 — donuts do bakery/](https://github.com/fredericojacobi/fred-ships-donuts/milestone/1). The progress of the phase is the progress of the milestone.

### 1.1 The document chain

Each delivery goes through a chain of documents, scaled to the size of the issue. The stage names are in [`docs/GLOSSARY.md`](docs/GLOSSARY.md) and are not translated. The templates, the examples and the `Source:` rule are in [`docs/templates/README.md`](docs/templates/README.md); this file only points to them.

| Stage | Who | Template | Example |
|---|---|---|---|
| Craving (idea) | Kevin | [`craving.md`](docs/templates/craving.md) | [`examples/craving.md`](docs/templates/examples/craving.md) |
| Flavor (the issue: What + Acceptance) | Kevin | [`flavor.md`](docs/templates/flavor.md) | [`examples/flavor.md`](docs/templates/examples/flavor.md) |
| Rise (TECH REVIEW) | Mel | [`rise.md`](docs/templates/rise.md) | [`examples/rise.md`](docs/templates/examples/rise.md) |
| Prep (PLAN) | Mel | [`prep.md`](docs/templates/prep.md) | [`examples/prep.md`](docs/templates/examples/prep.md) |
| Fry (TASK) | Stuart | [`fry.md`](docs/templates/fry.md) | [`examples/fry.md`](docs/templates/examples/fry.md) |
| Taste (QA REVIEW) | Bob | [`taste.md`](docs/templates/taste.md) | [`examples/taste.md`](docs/templates/examples/taste.md) |

Every issue carries a `size:` label, and it says how much of the chain the delivery uses:

- **size:L**: all six documents (Craving, Flavor, Rise, Prep, task, Taste). The Architect's handoff is a comment with two headings, `## TECH REVIEW` and then `## PLAN`.
- **size:M**: the issue (What + Acceptance), a short Architect handoff (`What to do`, `Files`, `Verification`) and a Taste.
- **size:S**: the issue (What + Acceptance) and a Taste. There is no handoff: the issue goes straight to Ready for Development (Stuart).

The report in section 5 follows the Taste for every size: `Result` (`pass` or `fail`) and one line per acceptance item of the issue, numbered `A1…`, with the command, the expected result and the actual result.

The team skills that produce and consume these documents live in `team/agents/<agente>/claude/skills/`, in the folder of the agent that uses them: the process skills, the project skills and the technical skills. There is no copy or link anywhere else: the source is the skill itself. The full map is in `team/README.md`. They are written in English, named in the official pattern (gerund); the `fsd-` prefix is reserved for the skills the product ships.

Every product skill (`src/skills/fsd-*`) follows our pattern, in fsd's terms (Craving, Flavor, Rise, Prep, task, Taste, `bakery/`):

- **Frontmatter:** `name` (the folder name), a single-line `description` (what it does, then "Use when …", then "Do NOT use for …"; up to 1024 characters, no angle brackets, no `>` or `|`), `license: Proprietary. See LICENSE`, `metadata.author` and `metadata.version` (semver, unquoted; a delivery that changes what ships of a skill raises it once, by one step: the alpha number while it is alpha, then patch for a fix, minor for something new, major only when it breaks existing use and with `Major-approved: <skill>` in a commit; `team/setup/check-skill-versions` checks it).
- **Body:** one purpose line under the title; `## Instructions` with `### Task N: <name>`, each ending with its **Expected result**; `## Examples` (**User says** / **Actions** / **Result**); `## Troubleshooting` (**Error** / **Cause** / **Solution**). `references/`, `scripts/`, `templates/` and `assets/` only when needed.
- **What the user reads:** the user wants to know what the agent will do, not what it will use. In everything a skill makes the agent say to the user (a question, a warning, a progress note, a refusal, a summary, a next step), it tells the agent to say what happens, in plain words, and not to name the command, the skill, the tool or anything else of the kind: "I will close the delivery: the donut moves to the finished ones", not "I will run `fsd donut takeout <donut> --yes`"; "I will check the delivery against what you approved", not "I will call `fsd-taste`". The names stay in the skill as instructions for the agent, and the agent gives one to the user only when the user asks for it.
- **Tests:** deterministic `node --test` tests for scripts (scripts are Node), and scenarios in `src/evals/<skill>/<case>/` (the format `claude plugin eval` reads, at least 5 per skill) for the model's behavior. `npm test` checks only their shape and the project each one builds; `team/setup/skill-evals run <skill> --model <opus|sonnet> --phase <before|after> --donut <donut>` runs them with the defaults of `claude plugin eval`, calls the model, costs tokens and records the result of each model and the cost in the donut. Whoever changes a skill (an agent included) suggests running that skill's evals and runs them only when the author says so explicitly; never in CI.
- **Validators:** each `SKILL.md` passes `quick_validate.py` of Anthropic's skill-creator, and the `score_skill.py` skill validator reports no `DESCRIPTION_MULTILINE` and no missing Instructions, Examples or Troubleshooting.

A product skill based on a third-party skill follows our pattern, not the original's: the `fsd-` prefix, the same frontmatter and sections. We write the text; the files do not cite the source skill.

## 2. Project (board)

The organization's Project (`agents.json` → `board`), **Status** field:

*Ready* is the queue the role pulls from; *-ing* means someone is working. In parentheses, the owner of the column. The `fsd-*` commands move the card and accept the name with or without the owner.

| Column | Meaning |
|---|---|
| Backlog (Kevin) | Outside the current phase. |
| Ready for Architecture (Mel) | Planned, in the Architect's queue. |
| Architecting (Mel) | The Architect prepares the handoff, in an **Arquiteto: passagem** comment with what to do, the files, the risks and the verification. |
| Ready for Development (Stuart) | Prepared, in the developer's queue. |
| Developing (Stuart) | Branch open, implementing **new** work. |
| In Review (Mel, Bob) | PR open. The review needs **2 approvals** on the last commit, never from the PR author: a PR from Stuart, Mel and Bob; from Mel, Bob and Kevin; from Bob, Mel and Kevin; from Kevin, Mel and Bob. A change request takes the issue to Changes Requested. |
| Changes Requested (Stuart) | The review requested changes: the author fixes them before any new card. `fsd-pr open` with the fix takes the issue back to In Review. |
| Ready to Merge (Kevin) | The PR has 2 approvals on the last commit, green CI and no change request: the supervisor merges. |
| Done | PR merged into `develop`; the issue was closed by `Closes #N` (`develop` is the default branch). |

The card's path and its detours, generated by `team/bin/fsd-flow`; do not edit by hand (`fsd-flow --write` updates it; `npm test` checks it):

<!-- flow:start -->
```mermaid
flowchart TD
  backlog["Backlog<br/>Kevin"]
  archReady["Ready for Architecture<br/>Mel"]
  arch["Architecting<br/>Mel"]
  devReady["Ready for Development<br/>Stuart"]
  dev["Developing<br/>Stuart"]
  review["In Review<br/>Mel, Bob"]
  changes["Changes Requested<br/>Stuart"]
  mergeReady["Ready to Merge<br/>Kevin"]
  done["Done"]
  any(["any column"])
  backlog -->|"fsd-dispatch"| archReady
  backlog -->|"fsd-dispatch"| devReady
  archReady -->|"fsd-arch"| arch
  arch -->|"fsd-arch"| devReady
  devReady -->|"fsd-dev"| dev
  dev -->|"fsd-pr"| review
  changes -->|"fsd-pr, fsd-dispatch"| review
  review -->|"fsd-review, fsd-qa, fsd-dispatch"| changes
  review -->|"fsd-review, fsd-qa, fsd-dispatch"| mergeReady
  mergeReady -->|"fsd-dispatch"| changes
  mergeReady -->|"fsd-merge"| done
  any -->|"fsd-qa, fsd-issue"| backlog
  dev -->|"manual"| devReady
  blocked{{"label blocked<br/>Kevin removes"}}
  backlog -.-> blocked
  archReady -.-> blocked
  arch -.-> blocked
  devReady -.-> blocked
  dev -.-> blocked
  review -.-> blocked
  changes -.-> blocked
  mergeReady -.-> blocked
  sk_backlog["skill: writing-issues, running-pm-workflow"]
  sk_backlog -.- backlog
  sk_arch["skill: writing-handoffs"]
  sk_arch -.- arch
  sk_dev["skill: running-dev-workflow, self-reviewing-changes"]
  sk_dev -.- dev
  sk_review["skill: reviewing-prs, running-qa-workflow"]
  sk_review -.- review
  sk_mergeReady["skill: running-pm-workflow"]
  sk_mergeReady -.- mergeReady
  denied{{"action denied?"}} --> team["team command<br/>team/common/team.md"]
  tech{{"technical question?"}} --> mel["Mel decides"]
  prod{{"product question?"}} --> kevin["Kevin decides"]
```
<!-- flow:end -->

## 3. Branch

- One branch per piece of work, in its own worktree created from `develop` by `fsd-dev start <n>` (with a donut: records the issue in the branch) or `fsd-dev start - <slug>` (without a donut). Nobody switches branches in the main folder.
- Git only with the simple commands: `checkout`, `branch`, `commit`, `pull`, `push` and `merge`. No rebase, squash, cherry-pick or `reset --hard`.
- **One commit per context:** each commit is assertive, concise and independent, and makes sense on its own. Code and the documentation that goes with it go in the same commit. A PR can have as many commits as it needs (for example, when the work splits into stages or different moments), with no limit; what is not allowed is one commit per minimal change of the same context. No `wip`, `fix typo` or `checkpoint`: fold those into the context's commit before the push.
- **One card at a time:** `fsd-dev start` refuses while another card is in Developing. Change request: card → Changes Requested → `fsd-pr open` with the fix → In Review; waiting for a review does not prevent the next card. A real impediment gets the `blocked` label and a `Blocked by #<m>: <o que destrava>` comment.
- A branch merged more than 1 h ago disappears on its own (worktree, local and remote branch): the supervisor runs `fsd-cleanup`, and no agent deletes a branch. Whatever is not clean or was not pushed stays.
- Kevin and Mel open documentation-only branches, without a card: `fsd-dev start - <slug> --docs`.
- `fsd-dev sync` (brings `develop` into the branch, by merge) only when the PR is in conflict. The developer's last task is the PR open with no conflict with `develop` (`fsd-pr open` refuses a branch in conflict; review and QA refuse a PR in conflict); a conflict that shows up after another merge is also the developer's: the supervisor sends the card back to Changes Requested.
- Name: `<tipo>/<número>-<slug>` with a donut (`feature/6-transaction-core`) and `<tipo>/<slug>` without one (`chore/docs-cleanup`), with the slug in lowercase and hyphens. The type is one of the commit types (below) or `feature`; `fsd-dev start` uses `feature` by default and `--fix`, `--docs` or `--chore`.
- The old branches (`feat/bakery-tasks`, `plan/bakery-tasks`) are not renamed.
- **Commit messages:** [Conventional Commits](https://www.conventionalcommits.org/), `<tipo>[(escopo)][!]: <resumo>`; with a donut, the header ends with the issue: `fix: wizard exits 1 after a failed run (#76)`. The full rule (types, lengths, `!` and `BREAKING CHANGE:`) is the one in `commitlint.config.mjs`, the single source: `fsd-pr open` checks the new commits before the push and CI (`.github/workflows/commits.yml`) checks the PR's commits; both refuse whatever breaks it.
- Nobody pushes directly to `develop` or `main`, and nobody force-pushes.

## 4. Pull request

- One PR per piece of work, based on `develop` (`fsd-pr open`). With a donut, the body carries `Closes #N`; it always says how it was verified and the deviations from `docs/spec/MAP.md` (preferably none).
- The Architect reviews in the PR. The review separates **blocks** from **improvement** and is published as a PR review.
- QA verifies and publishes a review: approves if everything passed, or requests changes with the tasks to reproduce.
- Stuart answers with a new commit per round of fixes, without force-push.
- With 2 approvals on the last commit, green CI and no conflict, the supervisor merges into `develop` (regular merge). The merge closes the issue, and the card goes to Done.
- A PR without an issue is also reviewed and merged, by its number.
- Documentation-only changes (`CONTRIBUTING.md`, `docs/`) also go in through a PR.

Rules of `develop`:
- the merge is a **regular merge** (merge commit), without squash or rebase: this way a branch that started from another one still recognizes the commits already merged and does not conflict for no reason;
- it needs **2 approvals** from peers, never from the PR author;
- a new push dismisses the approvals, and the approval must come after the last push. After a fix, whoever approved approves again;
- all review conversations must be resolved, with no open change request;
- changes go in only through a PR, via `fsd-merge`. Nobody pushes directly.

`main` belongs to the author and is protected by the `ProtMain` ruleset:
- it receives only the `develop → main` PR, and only the author merges it;
- the merge is a **regular merge** (merge commit), without squash or rebase;
- it needs **1 approval**, from someone who is not the PR author, given after the last push;
- all review conversations must be resolved;
- nobody pushes directly to or deletes `main`.

### Changelog

`CHANGELOG.md` (root, in English) follows [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/) and [SemVer](https://semver.org/spec/v2.0.0.html), and ships in the npm package.
- **Who and when:** whoever makes the PR (the dev) writes the line in the same PR, under `## [Unreleased]`, for every `feat`, `fix` or breaking change (`!`) that touches the product (`src/cli/`, `src/skills/`, `package.json`).
- **How:** one line for whoever uses the CLI, not the commit header, in the right group (`Added`, `Changed`, `Deprecated`, `Removed`, `Fixed`, `Security`, in that order), ending with the links to the PR and the issue: `([#108](https://github.com/fred-ships-donuts/fsd/pull/108), [#103](https://github.com/fred-ships-donuts/fsd/issues/103))`. A breaking change starts with **BREAKING** and carries the migration note.
- **What is left out:** `team/`, docs only, CI and refactors with no visible effect. These PRs get the `no-changelog` label, added by whoever opens the PR or by Kevin.
- **CI:** the `changelog` check fails a `feat`/`fix`/`!` PR that touches `src/cli/`, `src/skills/` or `package.json`, does not touch `CHANGELOG.md` and does not have the `no-changelog` label. It only checks that the file was touched; the text is reviewed by Mel and Bob.
- **Regression CI:** the `regression` workflow runs on every PR to `develop` and shows six checks, each its own: `build` (`npm run build`), `test` (`npm test`: tests of the CLI and of `team/bin/*.test.mjs`), `paths` (`npm run check:paths`), `format` (`npm run format:check`: prettier from `.prettierrc.json` over all JS/TS, including node executables without an extension, with braces on every `if`, `for` and `while`; `npm run format` fixes it), `docs` (`npm run check:docs`: the documentation of what the PR touched, see [Code documentation](#code-documentation)) and `shellcheck` (the bash scripts in `team/bin` and `team/setup`, picked by the shebang, severity `warning`). It spends no tokens: no Claude, no App key, no secret. `simulate-envs` does not run there: it is Bob's task in the verification (#153). Run the same commands before opening the PR.
- **Release** (who does it is open: the author's decision): renames `## [Unreleased]` to `## [x.y.z] - AAAA-MM-DD`, opens a new, empty `Unreleased`, updates the comparison links at the end, bumps the `version` in `package.json`, creates the `vX.Y.Z` tag and publishes the Release with the section's text: `gh release create vX.Y.Z --notes-file <arquivo>`.

## 5. Verification

Unit tests are a project rule for what is relevant (`docs/ARCHITECTURE.md#tests`): the PR brings the tests for the behavior that changed, and `npm test` passes. Each issue carries the manual verification in "Como verificar (aceite)". The PR reports what was run and what came out.

The PR's verification belongs to QA (Bob):
- **Own environment:** he fetches the PR branch into a worktree of his own, builds and runs fsd in an 80x24 tmux, with `HOME` and temporary folders, without touching the author's window or files.
- **What he checks:** each acceptance item, plus the obvious edge cases from the handoff. He writes down the command, the expected result and the actual result.
- **Result:**
  - everything passed: approves the PR with the list of what was run;
  - failed within the PR's scope: requests changes and the issue goes to Changes Requested (Stuart);
  - bug outside the scope: opens a `bug` issue with tasks, expected, actual and environment (commit, Node version, terminal).
- **Outside QA:** the header (the donut) is checked by the author; QA does not run visual tests on it.

**Before a PR that moves or renames files**, run `npm run check:paths` (`team/setup/check-paths`). It checks Markdown links and anchors, the paths of the team and installation scripts, the symbolic links and the product paths (`package.json`, `tsconfig.json`, imports from `src/`). Each problem comes out as `arquivo:linha`, and the exit code is 1 if there is any. Fix the reference in the same PR.

### Code documentation

Every exported function, class and method has a JSDoc in the `@types/node` style:

- **description**: what it does and when to use it, not the name repeated;
- **`@param`** with what a parameter means, when the name and the type do not say it;
- **`@returns`** with what comes back, when the type does not say it (special cases: `undefined`, the same text when nothing changes);
- **`@throws`** when it throws, with the class and when;
- **`@example`** when the usage is not obvious, with the real output (run the example before writing the result).

In TS the types come from the code and are not repeated in the JSDoc: `@param` and `@returns` are optional (a `@param` that exists must name a real parameter and say something), and exported interfaces, types and constants that are not functions need no JSDoc. In JS (`team/`) there is no type in the code, so every exported symbol has a JSDoc with `@param` for each parameter and `@returns`, both with the type (`@param {string} file`), and tsc checks them (`checkJs`, without `strict`). Comments are in English, in `src/` and in `team/`. The model is [`src/cli/core/donutFiles.ts`](src/cli/core/donutFiles.ts).

The rule applies to all the code, but it is enforced **only on what a donut touches**: an exported symbol with a line touched by the branch must be documented, and the rest of the file can wait its turn. `npm run check:docs` (`team/setup/check-docs`) checks this through `git blame`. Lines that came in by merge, formatting-only commits (`.git-blame-ignore-revs`) and the code older than the rule do not count. The same check runs in CI (`docs` job, required for the merge) and in Stuart's verification hook, right after each edit. Executables without an extension are left out: their usage header is already the documentation.

## 6. Coordination between sessions

- A donut is referenced by the issue number, never by the PR number. The PR comes after, in parentheses: `#142 (PR #140)`. This applies to the board, the comments, the handoffs and the messages between sessions.
- Every message between sessions cites the commit or the PR to read from.
- Hashes are copied from `git`, never written from memory.
- No agent asks, notifies, mentions or waits for the author, by any means. Technical question: Mel decides. Product, scope and acceptance: Kevin decides and records it in the issue.
- What is official (decision, handoff, review, QA result, bug) lives in a comment or a review on GitHub. A direct message between sessions is only for quick conversation.

### The team works on its own

Nobody waits for the author or for a human session to move on.
- **Waiting:** nobody waits asleep. The donut ends, the turn ends, and the supervisor sends the next one. Whoever waits for a peer records it with `fsd-await` (with `--when`, they are woken up when the PR condition happens) and ends the turn.
- **Handoff:** the official record lives on GitHub (comment, review, PR). The `fsd-*` commands already move the card; to talk to someone outside them, `fsd-say <agente>`.
- **Questions:**
  - technical (`fsd-ask technical`): goes to Mel, who decides;
  - about product, scope, acceptance or flow (`fsd-ask flow`): goes to Kevin, who decides (consulting Mel when it touches the design) and records it with `fsd-issue decide`.
  - Nobody stays idle waiting for the answer: they move on with what does not depend on it.
- **Blocked action** (permission, auto mode, App without access): try another legitimate path. If there is none, record it in the issue or the PR and move on with the rest.
- **Author only:** the merge into `main` and destructive actions.
