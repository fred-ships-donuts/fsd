# Flavor (SPEC)

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: <path>#<anchor> — <what it says, one line>

Source points to the Craving: `craving.md#expected-result`. A generic link such as "see SPEC" is not allowed: always a path plus an anchor.
An empty section is written `None`; never delete a heading.
Keep punctuation out of anchor headings (no `.` `:` `(` `—`).
When the user approves, run `fsd approve flavor <donut> --user "<their words>"`: it writes the `**Approved**` line with the sha of the file under the header block. Never write the line by hand, and never run it without the user's words.

## Behavior

What the app does, step by step.

## Inputs

Arguments, options, files, environment.

## Outputs and messages

Exact texts and exit codes.

## Must never

What must never happen, as the user said it, each row tied to the acceptance item whose test fails if it happens. Or `None - user: "<their words>"`.

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | <the harm> | A1 |

## External behavior

Each behavior of a third party this relies on, and how it is known: `sandbox`, `test`, `production`, `doc`, `vendor support` or `assumed` (an `assumed` row is a `blocks` open question). Or `None - <why no third party is touched>`.

| Behavior relied on | Verified by | Evidence |
| --- | --- | --- |
| <what the third party does, `the exact key or value`> | doc | <path:line of the source in this project, or the link> |

## Assumptions

Defaults the code decides, choices the user left to you (`y - Q<n> delegated`), and questions still to ask (`n`). A question the user answered lives under `## Answers`.

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| <ambiguity> | <what we will do> | <why> | n |

**Open questions:** <Q<n> and the question, with the default; `blocks` when the Flavor waits on it> or none - all resolved or logged above.

## Answers

Each reply verbatim, in the turn it arrives, and what carries it: an `A<n>`, an `N<n>`, `Assumptions` or `Out of scope`.

- Q1 <the question, in a few words>: "<the user's reply, verbatim>" - A1

## Acceptance

Each item is a heading `### A<n> <short title>` and can be checked on the real app. Its first paragraph is one EARS criterion with `SHALL` and a concrete value (`WHEN <trigger> THEN the <system> SHALL …`, `IF <condition> THEN …`, `WHILE <state> …`, `WHERE <feature> …`, `The <system> SHALL …`). Edge cases are items too. Examples go on `- ` lines under it. The Taste links to one of them.

### A1 <short title>

WHEN <trigger> THEN the <system> SHALL <observable outcome with a concrete value>.
- <example> → <result>; <the strong case> → <result>
