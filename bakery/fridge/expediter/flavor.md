# Flavor (SPEC): expediter

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines
- Source: craving.md#expected-result — one skill drives the chain from files and gates, and an approval holds only for the text approved

**Approved**: 2026-12-22 - user: "pode seguir e tomar decisoes por si so" - sha: 9e5f0e354228

## Behavior

1. `fsd approve <stage> [donut] --user "<words>"` (stage `craving`, `flavor` or `prep`) runs the structure check of the stage, then writes the approval line under the header block (after its `- ` lines; with none, right under the `# ` title), replacing the one already there. That structure check ignores the file's own approval line. For `craving` it also takes `--verdict` and `--why` and writes a `**Verdict**` line; for `flavor` and `prep` a `**Approved**` line. The line ends with ` - sha: <12 hex>`: the first 12 hex digits of the sha256 of the file with LF endings, without its leading YAML frontmatter and without its `**Approved**` and `**Verdict**` lines outside fenced blocks.
2. `fsd check craving|flavor|prep [donut] --approved` runs the structure check, then requires an approval line with a sha equal to the sha of the file now. Without `--approved` the check is unchanged.
3. `fsd check rise` and `fsd check prep` refuse a Flavor whose approval carries a sha that differs from the file now; an approval with no sha still counts there (Flavors approved before this delivery). `fsd check takeout` requires the Flavor and the Prep approved with a sha equal to the file now. A problem names the file it is in.
4. `[donut]` is optional in `fsd approve` and in `fsd check craving|flavor|rise|prep|taste|takeout`. A donut is in progress when it has a folder in `bakery/kitchen/` or `bakery/bench/`, none in `bakery/rack/` or `bakery/fridge/`, and no declined Verdict (`not now`, `do not build`). With exactly one in progress it is used; otherwise the command stops.
5. The skill `fsd-expediter` holds the chain in one table, finds the first broken stage of a donut from files and read-only gates alone, runs the skill of that stage, stops at each decision of the user and then reads the table again. Fry is closed when the donut has one task per `### <n>` item of the Prep's `## Delivery order` and all are `done` or `skipped` (`fsd donut list --json`); Taste when `taste.md` exists and `fsd check takeout` passes; it never probes with `fsd check taste`, which writes. A `not now` or `do not build` Verdict ends the drive; `smaller` sends it back to the Craving.
6. `fsd-craving`, `fsd-flavor` and `fsd-prep`, their templates and the gate hints tell the agent to run `fsd approve`, never to write the line by hand.

## Inputs

- `<stage>`: `craving`, `flavor` or `prep`.
- `[donut]`: a donut slug; optional (Behavior 4).
- `--user "<words>"`: required; the user's words on one line, 3 characters or more, with no `"`, `“` or `”`.
- `--verdict <build|smaller|not now|do not build>` and `--why "<text>"` (one non-empty line): required with `craving`, refused with the others.
- `--approved`: a flag of `fsd check craving`, `flavor` and `prep`.

## Outputs and messages

- `fsd approve` success: `<stage> approved: sha <12 hex>`, exit 0.
- Structure check fails: its usual problem lines, then `<stage> not approved: fix the problems first`, exit 1.
- Bad words: `--user needs the user's words: one line, 3 characters or more, with no quotes`, exit 1.
- Bad why: `--why needs one line of text`, exit 1.
- Craving without verdict: `craving needs --verdict <build|smaller|not now|do not build> and --why "<text>"`, exit 1.
- `--approved`, no line: `<file>: not approved (run: present it, then fsd approve <stage> <donut> --user "<their words>")`, exit 1.
- `--approved`, line with no sha: `<file>: the approval has no sha (run: fsd approve <stage> <donut> --user "<their words>")`, exit 1.
- `--approved`, sha differs: `<file>: changed after approval, sha <old> now <new> (run: present it again, then fsd approve <stage> <donut>)`, exit 1.
- More than one donut in progress: `more than one donut in progress (<a>, <b>): name one`, exit 1.
- None in progress: `no donut in progress: name one`, exit 1.

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | an approval is written without the user's words | A3 |
| N2 | a document changed after its approval passes `--approved` | A6 |
| N3 | a Rise, Prep or Takeout gate passes on a Flavor or Prep changed after approval | A9 |
| N6 | the expediter drives a delivery the user declined | A12 |
| N4 | an approved Flavor of before this delivery stops passing the gates | A8 |
| N5 | the expediter runs a later stage while an earlier one is broken | A12 |

## External behavior

None - only local files are read and written; the sha256 is computed by the Node standard library.

## Assumptions

| Assumption | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Who writes the sha | the CLI, `fsd approve` | a skill cannot compute a sha256 reliably | y - Q1 delegated |
| What the sha covers | the file without frontmatter and approval lines | the donut status in the frontmatter changes on takeout | y - Q1 delegated |
| Approvals with no sha | count in the downstream gates, refused by `--approved` | keeps every approved Flavor of before passing | y - Q1 delegated |
| The Rise | no approval and no sha | it has no user decision; its cold read is out of scope | y - Q1 delegated |
| Bench donut for the Prep | the expediter runs `fsd donut new <slug>` with the Kitchen slug | the slug must match the Kitchen folder | y - Q1 delegated |
| Staleness across stages | out of scope | the Craving puts it out | y - Q1 delegated |

**Open questions:** none - all resolved or logged above.

## Answers

- Q1 every gray area: "trabalhe autonomamente atribuindo as recomendacoes ao inves de realizar interacao comigo" - Assumptions

## Acceptance

### A1 Approve writes the line with its sha

WHEN the user runs `fsd approve flavor x --user "looks right"` on a Flavor that passes its check THEN the CLI SHALL write `**Approved**: <today> - user: "looks right" - sha: <12 hex>` under the header block, print `flavor approved: sha <12 hex>` and exit 0.
- second approve → one line only, replaced; prep.md frontmatter → kept, not hashed; a Prep with a changed approval → approved again

### A2 Approve refuses a document that fails its check

IF the structure check of the stage fails THEN `fsd approve` SHALL print the problems and `<stage> not approved: fix the problems first`, leave the file unchanged and exit 1.

### A3 Approve needs the user's words

IF `--user` is missing, shorter than 3 characters, or holds a quote or a newline THEN `fsd approve` SHALL print `--user needs the user's words: one line, 3 characters or more, with no quotes`, leave the file unchanged and exit 1.

### A4 Approve craving writes the verdict

WHEN the user runs `fsd approve craving x --verdict build --why "worth it" --user "go"` THEN the CLI SHALL write `**Verdict**: build - worth it - user: "go" - sha: <12 hex>` and exit 0; without `--verdict` or `--why` it SHALL print `craving needs --verdict <build|smaller|not now|do not build> and --why "<text>"` and exit 1.

### A5 Check with approved passes on the approved text

WHEN the file is unchanged since `fsd approve` THEN `fsd check <stage> x --approved` SHALL print `<stage> check: ok` and exit 0.

### A6 Check with approved refuses a changed document

IF the file changed after `fsd approve` THEN `fsd check <stage> x --approved` SHALL print `<file>: changed after approval, sha <old> now <new> (run: present it again, then fsd approve <stage> x)` and exit 1.
- no approval line → `not approved` message, exit 1; approval with no sha → `the approval has no sha` message, exit 1

### A7 Check without approved is unchanged

WHEN `fsd check flavor x` runs without `--approved` on a Flavor with no approval THEN the CLI SHALL print `flavor check: ok` and exit 0.

### A8 Approvals of before still count downstream

WHEN the Flavor carries an approval line with no sha THEN `fsd check rise x` and `fsd check prep x` SHALL treat the Flavor as approved, as before this delivery.

### A9 Downstream gates refuse a changed approved document

IF the approval of the Flavor carries a sha that differs from the file now THEN `fsd check rise` and `fsd check prep` SHALL print `flavor.md: changed after approval, sha <old> now <new> (run: present it again, then fsd approve flavor x)` and exit 1; `fsd check takeout` SHALL do the same for the Flavor and the Prep, and SHALL refuse an approval with no sha.

### A10 The donut is optional with one in progress

WHEN exactly one donut is in progress and the donut is omitted THEN `fsd check` and `fsd approve` SHALL use it.
- `kitchen/a` only → `a`; `kitchen/a` and `rack/a` → none in progress

### A11 The donut is required otherwise

IF the donut is omitted and zero or several donuts are in progress THEN the CLI SHALL print `no donut in progress: name one` or `more than one donut in progress (<a>, <b>): name one` and exit 1.

### A12 The expediter runs the first broken stage

The skill `fsd-expediter` SHALL list the stages in the order Craving, Flavor, Rise, Prep, Fry, Taste, Takeout, each with the condition that closes it (a gate, with `--approved` where the stage has an approval) and the skill or command it runs, and SHALL run only the first stage whose condition fails; on a `not now` or `do not build` Verdict it SHALL stop and run no stage.

### A13 The stage skills approve through the CLI

The skills `fsd-craving`, `fsd-flavor` and `fsd-prep` SHALL write the user's decision with `fsd approve`; neither they, their templates nor the hints of `fsd check` SHALL tell the agent to write the `**Approved**` or `**Verdict**` line by hand.
