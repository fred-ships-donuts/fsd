# fsd check rise

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/check-prep/flavor.md#answers — Q3: the mechanism of each Must never goes in the Rise

**Approved**: 2026-12-21 - user: "faca 4"

> Changed by the closed-circuit delivery (`bakery/<dir>/closed-circuit/flavor.md`): `fsd approve rise` and `--approved` exist, and the check needs the Flavor closed.

## Behavior

The Rise (`bakery/kitchen/<donut>/rise.md`) answers, besides feasibility and risks, how each harm of the Flavor's `## Must never` is prevented, which decisions cannot be undone, and what a reader who never saw the chat found wrong. Its sections, in order: `## Feasible`, `## Risks`, `## Must never`, `## Landing`, `## Discarded alternatives`, `## Cold read`, `## Open questions`.

- `## Must never`: a table `| # | Mechanism |` with one row per `N<n>` row of the Flavor: the guard, constraint, transaction or decision that prevents the harm, and where it lives. With no `N<n>` in the Flavor, `None - <why>`.
- `## Landing`: the one-way doors, a table `| Decision | Why it is one-way | How it lands |` (a data format, a public name, a schema, a file layout others read), or `None - <why nothing is one-way>`.
- `## Cold read`: once the Rise is written, one fresh sub-agent that never saw the chat reads the Flavor, the Rise and the repository and reports what contradicts the code, what nobody decided, and the failures nothing handles. Each finding is a row of `| Finding | Evidence | Resolution |`, resolved as `fixed - <what changed>`, `contested - <the file that shows it is wrong>` or `escalated - user: "<their words>"`. With no finding, `None - <what the reader probed>`; with no sub-agent, `not run - <why>`. One reader per Rise (a rule of the `fsd-rise` skill, not of the gate).

`fsd check rise <donut>` checks `bakery/kitchen/<donut>/rise.md` against `bakery/kitchen/<donut>/flavor.md` before the Rise is presented. It reads two files and runs no command or git, so it runs on every platform. Non-interactive, project scope, English; exit 0 when nothing is wrong (warnings alone do not fail), exit 1 otherwise. Each problem is one line `rise.md:<line>: <message>` or `rise.md: <message>`, a warning prefixed `warning: `, then `rise check: <n> problem(s)`; with none, `rise check: ok`.

- **Flavor approved:** a Flavor with no well-formed `**Approved**` line is `the Flavor is not approved (run: present the Flavor and write **Approved** with the user's words)`, and nothing else is checked.
- **Sections:** each missing one is `missing section: ## <name>`.
- **Feasible:** its first non-empty line starts with `Yes`, `Yes with changes` or `No`, else `## Feasible: does not start with Yes, Yes with changes or No`.
- **Must never:** a Flavor `N<k>` with no row, or a row whose mechanism is empty or a `<placeholder>`, is `N<k>: no mechanism`; a row for an id the Flavor lacks is `N<k>: not in the Flavor`; no rows and no `None - <why>` is `## Must never: no rows and no None - <why>`.
- **Landing:** a row with an empty cell is `landing "<decision>": <column> is empty`; no rows and no `None - <why>` is `## Landing: no rows and no None - <why>`.
- **Cold read:** a row with no evidence is `cold read "<finding>": no evidence`; a row whose resolution is not one of the three forms is `cold read "<finding>": open`; no rows and neither `None - …` nor `not run - …` is `## Cold read: no rows, no None - <what the reader probed>, no not run - <why>`; `not run - <why>` is the warning `the cold read did not run: <why>`.
- Fenced blocks (```) do not count.

The skill `fsd-rise` reads `flavor.md#must-never` besides `flavor.md#acceptance`, writes the mechanisms and the Landing, dispatches the cold read and resolves every finding, runs `fsd check rise <donut>`, then presents the Rise. The template and the example (`src/skills/fsd-rise/templates`, `docs/templates`) follow it, and the example passes the gate with the Flavor example.

## Inputs

- `fsd check rise <donut>`: `<donut>` is a donut slug; the files are `bakery/kitchen/<donut>/rise.md` and `bakery/kitchen/<donut>/flavor.md`.

## Outputs and messages

- `rise check: ok`, exit 0, or one line per problem and `rise check: <n> problem(s)`, exit 1.
- An invalid slug: `invalid donut name: <donut>`, exit 1.
- No Flavor: `no Flavor at bakery/kitchen/<donut>/flavor.md (run: write the Flavor first)`, exit 1.
- No Rise: `no Rise at bakery/kitchen/<donut>/rise.md (run: write the Rise first)`, exit 1.

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | a harm of the Flavor reaches the Prep with no mechanism that prevents it | A4 |
| N2 | the Rise passes with a cold-read finding nobody resolved | A6 |

## External behavior

None - no third party is touched; the command reads two local files.

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Where the cold read lives | a `## Cold read` section of the Rise | one file per stage, as the Taste keeps `## Findings` | y - Q1 delegated |
| Shape of the Landing | three columns: Decision, Why it is one-way, How it lands; or `None - <why>` | names the door, why it cannot be undone and how it ships | y - Q2 delegated |
| `fsd check prep` requires the Rise | no | the skills run each gate in order; the Prep gate stays as approved | y - Q3 delegated |
| Platform of `fsd check rise` | every platform | it reads two files and runs no shell or git, like `fsd check flavor` | y - Q4 delegated |
| An approval line on the Rise | none | the user approves the Flavor and the Prep; the Rise feeds the Prep | y - Q5 delegated |

**Open questions:** none - all resolved or logged above.

## Answers

- Q1 to Q5, delegated: "siga ate o craving, finalzie tudo e escreva um arquivo decisions.md infromando todas decisooes toomadas autonomamente" - Assumptions
- Resuming the work: "vamos ler o handoff e retomar as tarefass" - Assumptions

## Acceptance

### A1 Missing Rise sections are named

IF a Rise section is missing THEN `fsd check rise <donut>` SHALL print `rise.md: missing section: ## <name>` for each one and exit 1.

### A2 An unapproved Flavor stops the check

IF the Flavor has no well-formed `**Approved**` line THEN `fsd check rise` SHALL print `the Flavor is not approved (run: present the Flavor and write **Approved** with the user's words)` and exit 1.

### A3 Feasible gives a verdict

IF the first non-empty line of `## Feasible` does not start with `Yes`, `Yes with changes` or `No` THEN `fsd check rise` SHALL print `## Feasible: does not start with Yes, Yes with changes or No` with its line and exit 1.

### A4 Every harm of the Flavor has a mechanism

IF a Flavor `N<k>` has no Rise row or an empty or placeholder mechanism, or a Rise row names an id the Flavor lacks, THEN `fsd check rise` SHALL print `N<k>: no mechanism` or `N<k>: not in the Flavor` and exit 1.
- Flavor `None - user: "…"` and Rise `None - the Flavor has no Must never` → accepted

### A5 Each one-way door says how it lands

IF a `## Landing` row has an empty cell, or the section has no rows and no `None - <why>`, THEN `fsd check rise` SHALL print the problem and exit 1.

### A6 Every cold-read finding is resolved

IF a `## Cold read` row has no evidence or a resolution that is not `fixed - …`, `contested - …` or `escalated - user: "…"`, or the section has no rows and no `None - …` or `not run - …`, THEN `fsd check rise` SHALL print the problem and exit 1.
- `not run - no sub-agent` → `warning: rise.md:<line>: the cold read did not run: no sub-agent`, exit 0

### A7 The shipped example passes and the skill runs the gate

The Rise example `rise.example.md` SHALL pass `fsd check rise` against the Flavor example with `rise check: ok`, and the `fsd-rise` skill SHALL run `fsd check rise <donut>` before presenting the Rise.

### A8 A missing file or a bad slug stops the check

IF the slug is invalid, or `flavor.md` or `rise.md` does not exist under `bakery/kitchen/<donut>/`, THEN `fsd check rise` SHALL print `invalid donut name: <donut>`, `no Flavor at …` or `no Rise at …` and exit 1.
