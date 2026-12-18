# Delivery contracts (F3.7)

Every team task ends with a JSON delivery, validated by `fsd-deliver <file.json> [--acceptance N]`. The supervisor only
moves the card on with a valid delivery saved in `$FSD_STATE/entregas/<kind>/`. An invalid delivery is not saved. The agent
gets the list of errors and the command to run again. Validation spends no tokens.

## Kinds

| Contract | Role | `decide()` task | Tracks the acceptance |
|---|---|---|---|
| `triage` | Kevin | Backlog | no |
| `architecture` | Mel | `architecture` (Ready for Architecture) | no; writes the numbered acceptance |
| `review` | Mel | `review` (In Review) | yes |
| `code-delivery` | Stuart | `code-delivery` and `fix` | yes |
| `qa` | Bob | `qa` (In Review) | yes |
| `verdict` | judge | impasse | no; it is the `JUDGE_SCHEMA` of `fsd-judge.mjs` |
| `message` | everyone | `fsd-say` | no |

## Rules

- **Schema:** each `<kind>.schema.json` follows a subset of JSON Schema, validated by `bin/fsd-contract.mjs` with no dependency:
  `type`, `required`, `properties`, `additionalProperties`, `enum`, `const`, `minLength`, `maxLength`, `minimum`, `pattern`,
  `items`, `minItems` and `uniqueItems`. An unknown field is an error.
- **Definition of Done:** `x-dod` lists what "done" means for the kind. The delivery carries `dod: { <item>: true }` for each
  item, and a missing or `false` item makes the delivery invalid.
- **Traceability:** with `x-trace`, the delivery cites in `acceptance[].item` each numbered item of the card's acceptance, from 1
  to N (`--acceptance N`), with none missing and none invented. This links acceptance → commit → test → QA result.
- **Field required by file:** `x-when-files` (`{ "<field>": ["<prefix>", …] }`) makes the field required when the delivery
  changes a file under one of the prefixes: those in `files` and, in `fsd-pr open`, those in the branch diff against develop.
  Today only `code-delivery` uses it: `wizard` (what changed in the wizard, at which step) when the branch changes
  `src/cli/wizard/` or `src/cli/ui/`. `fsd-pr` puts the text in the PR's `## Wizard` section, and `fsd-qa prep` shows that
  section to Bob.
- **Examples:** `examples/<kind>/` has one `valid.json` and at least two `invalid-*.json`, in the format
  `{ "_why": "<part of the expected error>", "data": {…} }`. `bin/fsd-contract.test.mjs` checks them all.

## In the team commands (T3.7.3 and T3.7.6)

In the new session (`FSD_RUNNER=session`), three commands require `--delivery <file.json>`:

| Command | Contract | What must match the delivery |
|---|---|---|
| `fsd-pr open` | `code-delivery` | card, branch and HEAD. The command fills in the PR number when it creates it |
| `fsd-review post <n> approve\|changes` | `review` | PR, review head and verdict |
| `fsd-qa finish` | `qa` | PR, head and verdict (pass/fail) |

Without the delivery, or with an invalid one, nothing is published. The valid delivery is saved as in `fsd-deliver`.
`fsd-deliver template <kind>` prints an example that already validates, to use as a starting point.

**Tickets** (`fsd-ticket`): `model <kind> [--ref '#N']` prints the input (Baker fields empty; the rules on stderr);
`record <kind> <file> [--ref '#N']` validates the input, fills in `kind`, `v`, `id` (`<x-prefix>-<issue>-<seq>`), `by` (the
Unix owner of the process) and `at`, validates the Ticket and appends it to `$FSD_STATE/tickets/journal.jsonl`; `render <id>`
prints the Markdown. Schema keys: `x-prefix` (required), `x-v`, `x-label`, `x-ref: "required"`.

`oneOf` with `x-discriminator`: a closed branch (`additionalProperties: false`) is the full list of what is allowed, and only it
refuses an unknown field. With an open branch, the closed node also knows the branch's fields. A field declared in both the node
and the branch gives each error once.

The `Stop` hook only lets a task's turn end with that task's valid delivery, saved after the task started. It blocks at most 3
times; after that the turn ends and Kevin is told.
