## AD-001 The approval line ends with ` - sha: <12 hex>`

- Date: 2026-12-22
- Decision: `**Approved**` and `**Verdict**` lines end with ` - sha: <12 hex>`, an optional suffix of the existing patterns
- Why: every approved document and every gate reads it
- Donut: kitchen/expediter/rise.md#landing

## AD-002 What the approval sha covers

- Date: 2026-12-22
- Decision: the first 12 hex of the sha256 of the file with LF endings, without its leading YAML frontmatter and without its `**Approved**` and `**Verdict**` lines outside fenced blocks, computed only by `approvalSha`
- Why: changing it turns every approval into `changed`
- Donut: kitchen/expediter/rise.md#landing

## AD-003 The command `fsd approve`

- Date: 2026-12-22
- Decision: `fsd approve <craving|flavor|prep> [donut] --user "<words>"` (`--verdict`, `--why` for the Craving) is the only writer of an approval
- Why: skills and users type it
- Donut: kitchen/expediter/rise.md#landing

## AD-004 One folder per donut

- Date: 2026-12-24
- Decision: every document of a donut lives in `bakery/<bench|rack|fridge>/<donut>/`, with `donut.yaml` and its Frys as `fry/<NN>-<slug>.yaml`; `fsd donut migrate` moves the old layout, and A12 names it
- Why: every skill, gate and user reads it
- Donut: kitchen/donut-folder/rise.md#landing

## AD-005 The fields of donut.yaml

- Date: 2026-12-24
- Decision: `donut.yaml` holds `title`, `status` (`planning`, `in_progress`, `done`, `archived`, `declined`), `createdAt` and `updatedAt`, read by one parser in `donutFiles.ts` that keeps unknown fields
- Why: the CLI and the skills parse it
- Donut: kitchen/donut-folder/rise.md#landing

## AD-006 fsd donut list --json is schema 2

- Date: 2026-12-24
- Decision: `fsd donut list --json` prints `schema: 2`; an old-layout donut has `dir: "kitchen"`, `status: null` and `invalid`
- Why: agents parse it
- Donut: kitchen/donut-folder/rise.md#landing

## AD-007 The verdict word is bake

- Date: 2026-12-24
- Decision: the Craving verdicts are `bake`, `smaller`, `not now`, `do not build`; a `**Verdict**: build` already written reads as `bake`
- Why: Cravings and the skills write it
- Donut: kitchen/donut-folder/rise.md#landing

## AD-008 Local and project decisions

- Date: 2026-12-24
- Decision: a Landing row whose Decision cell ends with `(project)` goes to `bakery/kitchen/decisions.md` with the next Kitchen number, and its local entry gains `- Project: AD-<NNN>`; the others are `AD-<NNN>` of `bakery/<dir>/<donut>/decisions.md`; `Donut:` names `<donut>/rise.md#landing`, found by slug
- Why: `fsd-rise` step 8 writes it and the Prep reads it
- Donut: kitchen/donut-folder/rise.md#landing

## AD-009 Scenarios of the product skills live in src/evals

- Date: 2026-12-24
- Decision: the scenarios live in `src/evals/<skill>/<case>/`, in the format of `claude plugin eval`; `evals.json` leaves
- Why: tests, skills and authors read it
- Donut: skill-evals/rise.md#landing

## AD-010 A skill version grows by one step per delivery

- Date: 2026-12-24
- Decision: `check-skill-versions` compares with the base: one step per changed skill, a major only with `Major-approved: <skill>` in a commit
- Why: the CLI upgrades by version
- Donut: skill-evals/rise.md#landing

## AD-011 No text of the product mentions versioning

- Date: 2026-12-26
- Decision: No text the product delivers mentions git, commits or versioning, except the one rule
- Why: every skill, message and document from now on follows it
- Donut: the-user-owns-versioning/rise.md#landing

## AD-012 The command fsd called

- Date: 2026-12-26
- Decision: The command `fsd called <skill> --from <folder>` and its exit 0 in every case: a public command, documented; the name does not change
- Why: installed skills call it, and may be older or newer than the CLI
- Donut: closed-circuit/rise.md#landing

## AD-013 Closing a stage needs a Claude Code session

- Date: 2026-12-26
- Decision: Closing a stage needs a Claude Code session: the refusal says to open Claude Code
- Why: every later stage counts on it
- Donut: closed-circuit/rise.md#landing

## AD-014 The skills are called naturally, and nothing records the call

- Date: 2026-12-26
- Decision: `fsd called`, the record of the skill in the donut, the refusal to close a stage without it and `fsd donut redo` are removed. This replaces AD-012 and AD-013
- Why: the author prefers skills that are called naturally over a command that certifies the call. Each stage skill ends by calling the next one
- Donut: none, asked by the author after closed-circuit

## AD-015 One way into a donut and 8 skills

- Date: 2026-12-26
- Decision: `fsd-expediter` is the one way into a donut; `fsd-bakery-donuts` leaves, and `fsd-prep` reads the Kitchen
- Why: who installed it has to remove it
- Donut: closed-circuit/rise.md#landing

## AD-016 The evals follow the standard of Anthropic

- Date: 2026-12-26
- Decision: `skill-creator` creates the evals and measures the triggers, `claude plugin eval` runs the cases with its defaults; `src/evals/` stays
- Why: later donuts write and read evals this way
- Donut: closed-circuit/rise.md#landing
