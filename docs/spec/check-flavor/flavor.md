# fsd check flavor

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/check/flavor.md#behavior — `fsd check` checks a stage of the chain with a script

**Approved**: 2026-12-20 - user: "aprovado, faz o commit"

> Changed by the closed-circuit delivery (`bakery/<dir>/closed-circuit/flavor.md`): the approval carries no words of the user, and the check needs the Craving closed.

## Behavior

Each acceptance item stays a `### A<n> <short title>` heading (so `fsd check taste` and the Taste anchors do not change); its first paragraph is one EARS criterion with `SHALL` and a concrete value. Four sections join the Flavor: `## Must never`, `## External behavior`, `## Assumptions` and `## Answers`. `## Edge cases` leaves: each edge case is an `A<n>` criterion. When the user approves, the line `**Approved**: <YYYY-MM-DD> - user: "<their words>"` goes under the header block.

`fsd check flavor <donut>` checks the structure of `bakery/kitchen/<donut>/flavor.md` before the Flavor is presented. It does not need the donut in `bakery/bench` (the Flavor comes before `fsd donut new`), does not run commands or git, and does not require the approval: the Prep's gate will. Like the other `fsd check` stages it is non-interactive, project scope, English, exit 0 when nothing is wrong and exit 1 otherwise.

Each problem is one line `flavor.md:<line>: <message>`, or `flavor.md: <message>` with no line; a warning starts with `warning: ` and does not change the exit code.

- **Sections:** `## Behavior`, `## Inputs`, `## Outputs and messages`, `## Must never`, `## External behavior`, `## Assumptions`, `## Answers` and `## Acceptance`, each missing one is `missing section: ## <name>`.
- **Items:** at least one `### A<n>` (`no acceptance items`); an id twice is `A<n>: duplicate id`; a first paragraph with no `SHALL` is `A<n>: no SHALL in the criterion`; one with `SHALL` but not starting with `WHEN`, `WHILE`, `WHERE`, `IF` or `The` is a warning, `A<n>: no EARS keyword`.
- **Must never:** rows `| N<n> | <harm> | <A<n>> |`. A row whose last cell names no `A<n>` of the Flavor is `N<n>: names no acceptance item`. No row and no `None - user: "<words>"` is `## Must never: no rows and no None - user: "…"`.
- **External behavior:** rows `| <behavior> | <verified by> | <evidence> |`. Verified by is `sandbox`, `test`, `production`, `doc`, `vendor support` or `assumed`, else `external behavior: unknown verified by "<x>"`; an empty evidence is `external behavior: no evidence`; an `assumed` row needs a `blocks` on the `**Open questions:**` line (`external behavior: assumed with no blocks question`). A `doc` or `test` evidence names a `path:line` of the project (a path has a `/` or an extension; `:<n>-<m>` and `:<n>:<col>` are accepted) or a URL (`external behavior: <by> evidence names no path:line or URL`). Each `path:line` must be a regular file inside the project, links resolved (`external behavior: <path> not found`, `external behavior: <path> has no line <n>`, `external behavior: <path> is outside the project`), and each code span of the behavior must be on a cited line (`` external behavior: `<value>` is not at <path>:<n> ``). A URL is not opened, so the values of a row cited only by a URL are not checked. A pipe inside a cell is written `\|`. No row and no `None - <why>` is an error.
- **Assumptions:** rows `| <assumption> | <default> | <rationale> | <y…/n> |`; an empty default or rationale is an error; a `n` row while `**Open questions:**` reads `none` is `assumption not confirmed but open questions reads none`. No `**Open questions:**` line is a warning.
- **Answers:** each `- ` line holds a quoted reply (`"…"`) and names what carries it: an `A<n>`, an `N<n>`, `Assumptions` or `Out of scope`. `none - no question was asked` is complete. A `y` assumption with no quoted reply under `## Answers` is an error.
- **Approved:** when present, it must read `**Approved**: <YYYY-MM-DD> - user: "<words>"`, else `malformed **Approved** line`.
- Fenced blocks (```) do not count anywhere. Table header and separator rows are skipped.

The skill `fsd-flavor` asks every gray area before it writes, asks "what must never happen?" once, writes each reply verbatim under `## Answers` in the turn it arrives, runs `fsd check flavor <donut>`, presents the Flavor and stops for approval. It writes `**Approved**` only with the user's words. The templates (`src/skills/fsd-flavor/templates`, `docs/templates`) follow the new sections, and the example passes the gate.

## Inputs

- `fsd check flavor <donut>`: `<donut>` is a slug (`docs/spec/donut-files/flavor.md#45-donuts-in-bakery`).

## Outputs and messages

- `flavor check: ok`, exit 0, or one line per problem and `flavor check: <n> problem(s)`, exit 1. Warnings alone print the warnings and `flavor check: ok`.
- `<donut>` not a slug: `invalid donut name: <donut>`, exit 1.
- No file: `no Flavor at bakery/kitchen/<donut>/flavor.md (run: write the Flavor first)`, exit 1.

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | a Flavor with an item no test can prove passes the gate | A2 |
| N2 | an approval the user did not give passes as well-formed | A7 |

## External behavior

None - no third party is touched; the command reads one local file.

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Platform | runs on Windows too | it reads one file and runs no shell or git, unlike `taste` and `fry` | y - Q5 |

**Open questions:** none - all resolved or logged above.

## Answers

- Q1 item format: "Short heading + EARS line (Recommended)" - A2, A3
- Q2 sections: "4 new + Approved, no Edge cases (Recommended)" - A1, A4, A5, A6, A8
- Q3 approval: "Prep gate, later (Recommended)" - A7
- Q4 issue: "write spec in docs/spec and the code in the working tree. open the issue first with the Flavor on github then code locally. no branch,commit or pr until i ask" - Out of scope
- Q5 Windows: "sim" - Assumptions
- Q6 evidence of a fact (2026-12-21): "Conferir arquivo:linha (Recommended)" - A10
- Q7 weight of a wrong source: "Falhar, exit 1 (Recommended)" - A10

## Acceptance

### A1 Missing sections are named

IF a required section is missing THEN `fsd check flavor <donut>` SHALL print `flavor.md: missing section: ## <name>` for each one and exit 1.

### A2 An item without SHALL is refused

IF the first paragraph under a `### A<n>` has no `SHALL` THEN `fsd check flavor` SHALL print `flavor.md:<line>: A<n>: no SHALL in the criterion` and exit 1.
- `WHEN x THEN the CLI SHALL exit 1` → ok; `The export works` → refused; a duplicate `### A1` → `A1: duplicate id`.

### A3 A criterion without an EARS keyword is only a warning

WHEN a criterion has `SHALL` but starts with none of `WHEN`, `WHILE`, `WHERE`, `IF`, `The` THEN `fsd check flavor` SHALL print `warning: … A<n>: no EARS keyword` and still exit 0.

### A4 Must never rows point at real items

IF a `## Must never` row names no `A<n>` of the Flavor, or the section has no row and no `None - user: "…"`, THEN `fsd check flavor` SHALL print the problem and exit 1.

### A5 External behavior is verified or blocks

IF an `## External behavior` row has an unknown verified by, no evidence, or `assumed` without a `blocks` open question THEN `fsd check flavor` SHALL print the problem and exit 1.

### A6 Assumptions and Answers hold the user's words

IF an assumption has an empty default or rationale, is `n` while open questions reads `none`, is `y` with no quoted reply under `## Answers`, or an `## Answers` line has no quote or names nothing THEN `fsd check flavor` SHALL print the problem and exit 1.

### A7 A malformed approval is refused

IF a `**Approved**` line does not read `**Approved**: <YYYY-MM-DD> - user: "<words>"` THEN `fsd check flavor` SHALL print `malformed **Approved** line` and exit 1; with no such line it SHALL not complain.

### A8 The shipped example passes and the skill runs the gate

The template example `flavor.example.md` SHALL pass `fsd check flavor` with `flavor check: ok`, and the `fsd-flavor` skill SHALL run `fsd check flavor <donut>` before presenting the Flavor.

### A9 Bad names and missing files

IF `<donut>` is not a slug, or `bakery/kitchen/<donut>/flavor.md` does not exist, THEN `fsd check flavor` SHALL print `invalid donut name: <donut>` or `no Flavor at bakery/kitchen/<donut>/flavor.md (run: write the Flavor first)` and exit 1.

### A10 A sourced fact matches its source

IF a `doc` or `test` row of `## External behavior` names no `path:line` and no URL, cites a `path:line` that does not exist in the project, or has a code span of its behavior that is on none of the cited lines THEN `fsd check flavor` SHALL print the problem and exit 1.
- `` | the key is `call.fireMin` | doc | team/agents.json:42 | `` with `message.prepMin` on line 42 → `` `call.fireMin` is not at team/agents.json:42 ``.
