# skill-evals proofs

**HEAD**: 141db2d
**Tree**: clean
**Result**: 20 pass, 0 fail
**Shell**: /bin/sh

| Item | Proof | Result |
| --- | --- | --- |
| A1 | `run cases / ✔ A1 the skills load as one plugin outside the package` | pass |
| A2 | `run cases / ✔ A2 each skill has at least 5 scenarios` | pass |
| A3 | `run cases / ✔ A3 every world builds its own project` | pass |
| A4 | `run cases / ✔ A4 the scenarios go past the answer` | pass |
| A5 | `run records / ✔ A5 the results of each model are kept apart` | pass |
| A6 | `run records / ✔ A6 two cost records per skill` | pass |
| A7 | `run records / ✔ A7 no spend is left out` | pass |
| A7 | `team/setup/skill-evals check --donut skill-evals` | pass |
| A8 | `run versions / ✔ A8 versions grow soberly` | pass |
| A8 | `team/setup/check-skill-versions origin/develop` | pass |
| A9 | `run records / ✔ A9 nothing calls a model by itself` | pass |
| A10 | `team/setup/skill-evals compare --donut skill-evals --known` | pass |
| A11 | `team/setup/skill-evals compare --donut skill-evals` | pass |
| A12 | `run cases / ✔ A12 the Craving has no fixed number of lines` | pass |
| Build | `npm run build` | pass |
| Build | `npm run typecheck:tests` | pass |
| Build | `npm run format:check` | pass |
| Build | `npm run check:docs` | pass |
| Build | `npm run check:paths` | pass |
| Build | `npm test` | pass |

## Output

`node --import ./team/setup/test-env.mjs --test --test-reporter=spec team/bin/skill-cases.test.mjs` - exit 0

```
✔ A1 the skills load as one plugin outside the package (1.267634ms)
✔ every scenario has a prompt, an expected outcome and graders that can fail (8.732033ms)
✔ A2 each skill has at least 5 scenarios (0.888293ms)
✔ A4 the scenarios go past the answer (0.461393ms)
✔ A3 every world builds its own project (18669.557893ms)
✔ A12 the Craving has no fixed number of lines (0.556318ms)
ℹ tests 6
ℹ suites 0
ℹ pass 6
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 18835.266984
```

`node --import ./team/setup/test-env.mjs --test --test-reporter=spec team/bin/skill-evals.test.mjs` - exit 0

```
✔ A5 the results of each model are kept apart (160.709915ms)
✔ A5 the results of each model are kept apart: a line keeps the text that ran (175.837287ms)
✔ A6 two cost records per skill (89.13221ms)
✔ A7 no spend is left out (389.136425ms)
✔ A9 nothing calls a model by itself (43.680662ms)
ℹ tests 5
ℹ suites 0
ℹ pass 5
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 921.909681
```

`team/setup/skill-evals check --donut skill-evals` - exit 0

```
records check: ok
```

`node --import ./team/setup/test-env.mjs --test --test-reporter=spec team/bin/check-skill-versions.test.mjs` - exit 0

```
✔ A8 versions grow soberly (646.93133ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 706.815069
```

`team/setup/check-skill-versions origin/develop` - exit 0

```
skill versions: ok
```

`team/setup/skill-evals compare --donut skill-evals --known` - exit 0

```
compare: ok
```

`team/setup/skill-evals compare --donut skill-evals` - exit 0

```
claude-opus-5-6 fsd-flavor: 1 -> 1
claude-opus-5-6 fsd-fry: 0.717 -> 1
claude-opus-5-6 fsd-prep: 0.911 -> 1
claude-opus-5-6 fsd-rise: 1 -> 1
claude-opus-5-6 fsd-taste: 1 -> 1
claude-sonnet-5-6 fsd-bakery-donuts: 1 -> 1
claude-sonnet-5-6 fsd-coding: 0.8 -> 1
claude-sonnet-5-6 fsd-craving: 1 -> 1
claude-sonnet-5-6 fsd-expediter: 1 -> 1
claude-sonnet-5-6 fsd-flavor: 1 -> 1
claude-sonnet-5-6 fsd-fry: 0.383 -> 1
claude-sonnet-5-6 fsd-prep: 0.8 -> 1
claude-sonnet-5-6 fsd-rise: 1 -> 1
claude-sonnet-5-6 fsd-taste: 0.933 -> 1
compare: ok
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

format: 334 file(s) formatted correctly
```

`npm run check:docs` - exit 0

```
> fred-ships-donuts@1.0.0 check:docs
> node team/setup/check-docs

check-docs: 33 file(s) checked, documentation up to date
```

`npm run check:paths` - exit 0

```
> fred-ships-donuts@1.0.0 check:paths
> node team/setup/check-paths

check-paths: 1487 links and paths verified, 0 broken
```

`npm test` - exit 0

```
✔ --dry shows the prompts and never calls the model (166.33358ms)
✔ a run reports hits and misses, stops at the first skill, and --propose asks only for the skills that missed (379.678315ms)
✔ a failed call exits 1 with the reason; bad cases and a missing role exit 2 (439.46948ms)
✔ no file of the team builds a path with URL.pathname (8.215717ms)
✔ the commands run from a path with spaces (533.318468ms)
✔ test-env: what a test leaves in the temporary folder is removed, passed or failed (261.733499ms)
✔ test-env: an interrupted run is removed too (281.369722ms)
ℹ tests 1196
ℹ suites 54
ℹ pass 1196
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 271721.812165
```
