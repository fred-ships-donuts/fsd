# Fry self-check

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/check/flavor.md#fsd-check-fry — `fsd check fry` refuses the mechanical cheats

**Approved**: 2026-12-21 - user: "faca 4"

## Behavior

`fsd check fry` refuses the cheats a script can see (a test deleted, skipped or isolated, a suppression, fewer assertions). The rest needs judgement, so `fsd-fry` gains a self-check the agent runs on its own tests after building a task and before `fsd check fry`:

- **Count:** the project has at least as many tests as before the task.
- **Deviation:** when the code departs from the Flavor or the Prep, a comment `SPEC_DEVIATION: <what departs>` with `Reason: <why>` on the next line marks it, and the Taste's Verifier reads it.
- **Each new test:** asserts something; is not shallow (it would fail under a plausible wrong implementation: no tautology, no "no error" as the only assertion unless that is the item, no call count or spy where the item demands the resulting state, every field the item names asserted); traces to a Flavor item; its name starts with that item's id.
- **Anti-patterns**, each one a failed self-check: closing the task before `fsd check fry` passes; asserting a call count or a spy instead of the resulting state; weakening an assertion to pass; deleting or skipping a test to pass; a speculative test with no Flavor item; a test of a framework or library.

A failed self-check means rewriting or removing the affected tests, then the self-check again. `fsd-coding` points to it from its check fry. No command changes.

## Inputs

None - the self-check reads the task's tests and the Flavor items it closes.

## Outputs and messages

None - no command prints anything new.

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | a task is closed with a test weakened, deleted or made shallow to pass | A1 |

## External behavior

None - no third party is touched.

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Where the self-check lives | text in `fsd-fry`, no new gate | the mechanical part is already `fsd check fry`; the rest needs judgement no script has | y - Q1 delegated |

**Open questions:** none - all resolved or logged above.

## Answers

- Q1 self-check, delegated: "siga ate o craving, finalzie tudo e escreva um arquivo decisions.md infromando todas decisooes toomadas autonomamente" - Assumptions

## Acceptance

### A1 fsd-fry runs the self-check before it closes the task

The `fsd-fry` skill SHALL have a step that checks the test count, the `SPEC_DEVIATION` marker, that each new test asserts, is not shallow, traces to a Flavor item and is named after it, and the anti-patterns, placed before the task that runs `fsd check fry` and closes the task.

### A2 fsd-coding points to it

The `fsd-coding` skill SHALL point to the self-check of `fsd-fry` in its step that runs the check.
