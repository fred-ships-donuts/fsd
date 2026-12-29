# fsd check craving

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/check-flavor/flavor.md#behavior — the Flavor starts from the Craving's expected result

**Approved**: 2026-12-21 - user: "faca 4"

> Changed by the closed-circuit delivery (`bakery/<dir>/closed-circuit/flavor.md`): the verdict carries no words of the user.

## Behavior

The Craving (`bakery/kitchen/<donut>/craving.md`) says, besides the problem, who and what is out, how big the problem is, what would make the delivery worth having done, and whether the user decided to build it. Its sections, in order: `## Problem`, `## Who`, `## Evidence`, `## Expected result`, `## Success`, `## Out of scope`.

- `## Evidence`: the number that moved the decision, one `- <the number> - source: <where it came from>` line each, or `Unmeasured - <what people said instead>` (a capability that does not exist yet has nothing to measure).
- `## Success`: `Worked if: <the outcome in the problem's own unit, with a number, and roughly by when>`; `Going wrong:` and `Review:` lines are optional. A declined Craving writes `None - declined`.
- **Verdict:** after the Craving is written, the agent states one of four verdicts with the reason and stops: `bake` (`build`, written before, is read as `bake`), `smaller` (build something smaller or different), `not now`, `do not build`. When the user decides, the line `**Verdict**: <verdict> - <why> - user: "<their words>"` goes under the header block.

`fsd check craving <donut>` checks `bakery/kitchen/<donut>/craving.md` before it is presented. It reads one file and runs no command or git, so it runs on every platform. Non-interactive, project scope, English; exit 0 when nothing is wrong (warnings alone do not fail), exit 1 otherwise. Each problem is one line `craving.md:<line>: <message>` or `craving.md: <message>`, a warning prefixed `warning: `, then `craving check: <n> problem(s)`; with none, `craving check: ok`.

- **Sections:** each missing one is `missing section: ## <name>`.
- **Evidence:** a `- ` line with no digit or no `source:` is `evidence: no number and source`; no lines and no `Unmeasured - …` is `## Evidence: no number and no Unmeasured - <what people said instead>`.
- **Success:** no `Worked if:` line is `## Success: no Worked if line`, and one with no digit is `## Success: Worked if has no number`; a Craving whose verdict is `not now` or `do not build` may write `None - <why>` instead.
- **Verdict:** a `**Verdict**` line that does not read `**Verdict**: <bake | smaller | not now | do not build> - <why> - user: "<words>"` is `malformed **Verdict** line`; no `**Verdict**` line is the warning `no **Verdict** line (run: present the Craving and write the user's verdict)`.
- Fenced blocks (```) do not count.

The skill `fsd-craving` asks for the number before it looks one up, writes Evidence and Success, runs `fsd check craving <donut>`, presents the verdict with the reason and stops, then writes `**Verdict**` only with the user's words. The template and the example (`src/skills/fsd-craving/templates`, `docs/templates`) follow it, and the example passes the gate.

## Inputs

- `fsd check craving <donut>`: `<donut>` is a donut slug; the file is `bakery/kitchen/<donut>/craving.md`.

## Outputs and messages

- `craving check: ok`, exit 0, or one line per problem and `craving check: <n> problem(s)`, exit 1.
- An invalid slug: `invalid donut name: <donut>`, exit 1.
- No Craving: `no Craving at bakery/kitchen/<donut>/craving.md (run: write the Craving first)`, exit 1.

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | a Craving passes with a Success nobody can measure | A3 |
| N2 | a verdict the user did not give is accepted as theirs | A4 |

## External behavior

None - no third party is touched; the command reads one local file.

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Evidence as a section | `## Evidence` of its own | a section the gate can find; Problem stays the pain in prose | y - Q1 delegated |
| Success measured | `Worked if:` with a digit; Going wrong and Review optional | the number is what turns a wish into a bet; the rest only when much is at stake | y - Q2 delegated |
| Where the verdict lives | a `**Verdict**` line under the header, with the user's words | one place, the same shape as `**Approved**` | y - Q3 delegated |
| A missing verdict | a warning, not an error | the gate runs before the Craving is presented, when no verdict exists yet | y - Q4 delegated |
| `fsd check flavor` requires the verdict | no | the skills run each gate in order; the Flavor gate stays as approved | y - Q5 delegated |
| Platform of `fsd check craving` | every platform | it reads one file and runs no shell or git | y - Q6 delegated |

**Open questions:** none - all resolved or logged above.

## Answers

- Q1 to Q6, delegated: "siga ate o craving, finalzie tudo e escreva um arquivo decisions.md infromando todas decisooes toomadas autonomamente" - Assumptions
- Resuming the work: "vamos ler o handoff e retomar as tarefass" - Assumptions

## Acceptance

### A1 Missing Craving sections are named

IF a Craving section is missing THEN `fsd check craving <donut>` SHALL print `craving.md: missing section: ## <name>` for each one and exit 1.

### A2 Evidence carries a number and its source

IF an `## Evidence` line has no digit or no `source:`, or the section has no lines and no `Unmeasured - …`, THEN `fsd check craving` SHALL print the problem with its line and exit 1.
- `- 14 weekly summaries by hand - source: the analysts' team lead` → ok; `Unmeasured - nobody counts them` → ok

### A3 Success is measured

IF `## Success` has no `Worked if:` line, or its `Worked if:` has no digit, THEN `fsd check craving` SHALL print `## Success: no Worked if line` or `## Success: Worked if has no number` and exit 1.
- verdict `not now` or `do not build` and `None - declined` → accepted

### A4 The verdict is the user's

IF a `**Verdict**` line does not read `**Verdict**: <bake | smaller | not now | do not build> - <why> - user: "<words>"` THEN `fsd check craving` SHALL print `malformed **Verdict** line` and exit 1; with no such line it SHALL print the warning `no **Verdict** line (run: present the Craving and write the user's verdict)` and exit 0 when nothing else is wrong.

### A5 The shipped example passes and the skill runs the gate

The Craving example `craving.example.md` SHALL pass `fsd check craving` with `craving check: ok`, and the `fsd-craving` skill SHALL run `fsd check craving <donut>` before presenting the verdict.

### A6 A missing file or a bad slug stops the check

IF the slug is invalid or `bakery/kitchen/<donut>/craving.md` does not exist THEN `fsd check craving` SHALL print `invalid donut name: <donut>` or `no Craving at bakery/kitchen/<donut>/craving.md (run: write the Craving first)` and exit 1.
