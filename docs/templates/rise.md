# Rise (TECH REVIEW)

- Stage: Rise
- Owner: Architect
- Source: <path>#<anchor> — <what it says, one line>

Source points to the Flavor acceptance: `flavor.md#acceptance`. A generic link such as "see SPEC" is not allowed: always a path plus an anchor.
An empty section is written `None - <why>`; never delete a heading.
When the user accepts, run `fsd approve rise <donut>`: it writes the `**Approved**` line with the sha of the file under the header block. Never write the line by hand, and never run it before the user decides.

## Feasible

One line that starts with Yes, Yes with changes or No, and why.

## Risks

What can go wrong and how to contain it. The Prep links to this heading. End with the security pass: untrusted input reaching a shell, a path or a parser; secrets in output or files; writes outside the project; new dependencies or downloads; permissions. Or `- Security: none - <why>`.

## Must never

One row per `N<n>` of the Flavor's `## Must never`: the guard, constraint, transaction or decision that prevents the harm, and where it lives. Or `None - the Flavor has no Must never`.

| # | Mechanism |
| --- | --- |
| N1 | <what prevents it, and where> |

## Landing

The one-way doors: decisions that cannot be undone once shipped (a data format, a public name, a schema, a file layout others read), why, and how each lands. Or `None - <why nothing is one-way>`.

| Decision | Why it is one-way | How it lands |
| --- | --- | --- |
| <the decision> | <who depends on it> | <how it ships safely> |

## Discarded alternatives

What was considered and why it was dropped.

## Cold read

What a fresh sub-agent that never saw the chat found, reading the Flavor, this Rise and the project. Each finding resolved as `fixed - <what changed>`, `contested - <the file that shows it is wrong>` or `escalated - user: "<their words>"`. Or `None - <what the reader probed>`, or `not run - <why>`.

| Finding | Evidence | Resolution |
| --- | --- | --- |
| <the gap> | <file:line, or the document and its heading> | fixed - <what changed> |

## Open questions

What is still unknown, and who answers.
