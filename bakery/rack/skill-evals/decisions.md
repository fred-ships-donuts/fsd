## AD-001 Scenarios of the product skills live in src/evals

- Date: 2026-12-24
- Decision: the scenarios live in `src/evals/<skill>/<case>/`, in the format of `claude plugin eval`; `evals.json` leaves
- Why: tests, skills and authors read it
- Donut: skill-evals/rise.md#landing
- Project: AD-009

## AD-002 src is the plugin fsd, only for evals

- Date: 2026-12-24
- Decision: `src/.claude-plugin/plugin.json` names the plugin `fsd`; it is outside the npm package
- Why: the name prefixes the skills in a run (`fsd:fsd-craving`)
- Donut: skill-evals/rise.md#landing

## AD-003 The columns of the records

- Date: 2026-12-24
- Decision: the four CSV files have a header line, and columns are only added at the end
- Why: the next donuts compare with them
- Donut: skill-evals/rise.md#landing

## AD-004 A skill version grows by one step per delivery

- Date: 2026-12-24
- Decision: `check-skill-versions` compares with the base: one step per changed skill, a major only with `Major-approved: <skill>` in a commit
- Why: the CLI upgrades by version
- Donut: skill-evals/rise.md#landing
- Project: AD-010
