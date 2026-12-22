# fsd link skill

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

### 5.4 `fsd link skill [nome]`

- Creates the link `.claude/skills/<nome>` → `.fsd/skills/<nome>` for installed skills **without a link** (registered with `linked: false`, or with the link deleted by hand). Without `nome`, handles all skills in that situation; with `nome`, only that one. Reads the global registry and, if it exists, the project one, like `update skill`; does not open the wizard or require a TTY.
- If the link path is free, creates the link and writes `linked: true`. If an original is in place (conflict), **without `--force`** nothing is changed, it prints `skill <nome>: <caminho> exists and is not managed by fsd (use --force to replace)` and the exit is 1.
- With `--force` / `-f`, the original is replaced by the link, all or nothing (the original only goes away after success, 6.2 rule 9), and the registry becomes `linked: true`.
- Skill that already has the correct link: `skip (already linked)`. `nome` not installed: `skill <nome> is not installed`, exit 1.
- Does not create the base structure or install skills: it only works on what the registry already has.

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | an original skill is replaced without `--force` | A1 |

## External behavior

None - the command creates local links only.

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

### A1 12.28 `fsd link skill [nome]` creates the link of skills without a link and writes `linked: true`; with an original in place, it only replaces it with `--force`/`-f` (exit 1 without it).

WHEN the user runs `fsd link skill [nome]` THEN fsd SHALL create the link of each skill without one and write `linked: true`, and IF an original is in place THEN it SHALL replace it only with `--force`/`-f` (exit 1 without it).
