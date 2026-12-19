# fsd init

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

### 5.1 `fsd init`

- Takes no arguments. Any argument is a usage error (exit 1).
- In a terminal with a TTY, it opens the wizard (section 6).
- Without a TTY (CI, pipe), it opens nothing: `fsd init requires an interactive terminal` and exit 1. A TTY is an interactive terminal, with keyboard and screen; the menu does not work without it.
- Before opening the menu, it applies the CLI auto-update if it is on (7).

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Acceptance

### A1 12.2 `fsd init` with an argument exits with 1; without a TTY it exits with 1 and writes nothing.
