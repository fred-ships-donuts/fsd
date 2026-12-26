# Packaging

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

- npm package name: **`fred-ships-donuts`**.
- `package.json`: `bin` is `{ "fsd": "./dist/cli/fsd.js" }`, `files: ["dist", "!dist/**/*.map", "src/skills", "!src/skills/**/evals", "!src/skills/**/README.md"]`, `engines.node` is `>=22`.
- `ink` and `react` go in `dependencies`; `@types/react` and `tsx` in `devDependencies`. `commander` goes in `dependencies`; `@clack/prompts` is removed.
- `tsconfig.json` with `jsx: react-jsx`; `tsc` compiles the `.tsx` files to `dist/`.
- `tsc` does not copy `.md`/`.py`, so the catalog is read from `src/skills` and not from `dist`.
- `npm run build` empties `dist/` first: `tsc` never deletes, and an old file would ship.
- No text of the package mentions versioning, except the one rule (the Flavor of the donut `the-user-owns-versioning` A3); `src/cli/packageText.test.ts` checks it.
- `dist/cli/fsd.js` needs the execute bit and the shebang.
- Before publishing, check the content with `npm pack --dry-run`: it must contain `dist/` and `src/skills/`, and no `evals/`.
- The package is named `fred-ships-donuts` and the command is `fsd`. Since the binary name differs from the package name, `npx` does not pick it on its own: the usage is `npx -p fred-ships-donuts fsd init`.
- Distribution through npm: `npx -p fred-ships-donuts fsd init` or a global install (`npm i -g fred-ships-donuts`); new versions arrive through `fsd update`, through the auto-update of `fsd init` (7) or by reinstalling.

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | the package ships the evals of a skill | A2 |

## External behavior

| Behavior | Verified by | Evidence |
| --- | --- | --- |
| npm leaves out of the package the paths that a `!` pattern of `files` names | doc | https://docs.npmjs.com/cli/v10/configuring-npm/package-json#files |

## Assumptions

None - the behavior was decided by the author, not assumed; the decisions are in `docs/DECISIONS.md` and in the issues.

**Open questions:** none.

## Answers

none - this Flavor was written before the Answers section existed; the author's decisions are in `docs/DECISIONS.md` and in the issues, not copied here.

## Acceptance

### A1 Package name, binary and Node version

The npm package SHALL be named `fred-ships-donuts`, with `bin` `{ "fsd": "./dist/cli/fsd.js" }` and `engines.node` `>=22`.

### A2 The package carries the build and the catalog, not the evals

WHEN `npm pack --dry-run` runs THEN its list SHALL contain `dist/` and `src/skills/`, and SHALL NOT contain `CHANGELOG.md`, any `.map`, any `evals/` or skill `README.md`.

### A3 The binary runs

The file `dist/cli/fsd.js` SHALL have the execute bit and the shebang.
