# donut-folder proofs

**HEAD**: e4c5d52
**Tree**: clean
**Result**: 18 pass, 0 fail
**Shell**: /bin/sh

| Item | Proof | Result |
| --- | --- | --- |
| A1 | `run unit / ✔ A1 donut new creates only donut.yaml in planning` | pass |
| A2 | `run unit / ✔ A2 every stage reads and writes the donut folder` | pass |
| A3 | `run unit / ✔ A3 approving the Prep starts the execution` | pass |
| A4 | `run unit / ✔ A4 a declined Craving goes to the fridge` | pass |
| A5 | `run unit / ✔ A5 the rise skill writes local and project decisions` | pass |
| A6 | `run unit / ✔ A6 discard removes the bench folder only with yes` | pass |
| A7 | `run unit / ✔ A7 frys live under fry` | pass |
| A8 | `run unit / ✔ A8 migrate leaves one folder per donut` | pass |
| A9 | `run unit / ✔ A9 migrate never overwrites` | pass |
| A10 | `run unit / ✔ A10 migrate leaves the project decisions alone` | pass |
| A11 | `run unit / ✔ A11 the verdict is bake` | pass |
| A12 | `run unit / ✔ A12 old layout stops the other commands` | pass |
| A13 | `run unit / ✔ A13 a planning donut is not taken out` | pass |
| A14 | `run unit / ✔ A14 a donut that cannot migrate is undone` | pass |
| Build | `npm run build` | pass |
| Build | `npm run typecheck:tests` | pass |
| Build | `npm run format:check` | pass |
| Build | `npm test` | pass |

## Output

`node --import ./team/setup/test-env.mjs --import tsx --test --test-reporter=spec "src/cli/**/*.test.ts"` - exit 0

```
▶ Transaction.writeTextFiles
  ✔ writes the files; the run directory is gone at the end (7.551385ms)
  ✔ undo restores the original, and removes a file that did not exist (2.901697ms)
  ✔ a failing write undoes the files already recorded (2.536323ms)
  ✔ a file that changed since planning is Stop(changed) with undo (2.056776ms)
  ✔ backup-<n> does not collide with the JSON files of the same run (3.522981ms)
✔ Transaction.writeTextFiles (19.994211ms)
ℹ tests 243
ℹ suites 54
ℹ pass 243
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2400.197889
```

`npm run build` - exit 0

```
> fred-ships-donuts@1.0.0 build
> tsc


> fred-ships-donuts@1.0.0 postbuild
> node -e "require('node:fs').chmodSync('dist/cli/fsd.js', 0o755)"
```

`npm run typecheck:tests` - exit 0

```
> fred-ships-donuts@1.0.0 typecheck:tests
> tsc -p tsconfig.test.json
```

`npm run format:check` - exit 0

```
> fred-ships-donuts@1.0.0 format:check
> node team/setup/format --check

format: 324 file(s) formatted correctly
```

`npm test` - exit 0

```
✔ --dry shows the prompts and never calls the model (146.923747ms)
✔ a run reports hits and misses, stops at the first skill, and --propose asks only for the skills that missed (292.608569ms)
✔ a failed call exits 1 with the reason; bad cases and a missing role exit 2 (397.973025ms)
✔ no file of the team builds a path with URL.pathname (9.682345ms)
✔ the commands run from a path with spaces (485.564298ms)
✔ test-env: what a test leaves in the temporary folder is removed, passed or failed (227.31652ms)
✔ test-env: an interrupted run is removed too (271.593094ms)
ℹ tests 1185
ℹ suites 54
ℹ pass 1185
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 245906.21936
```
