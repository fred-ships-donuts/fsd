# Packaging

- Stage: Flavor
- Owner: PM + Architect
- Size limit: 120 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal the CLI serves

## Behavior

- npm package name: **`fred-ships-donuts`**.
- `package.json`: `bin` is `{ "fsd": "./dist/cli/fsd.js" }`, `files: ["dist", "src/skills"]`, `engines.node` is `>=22`.
- `ink` and `react` go in `dependencies`; `@types/react` and `tsx` in `devDependencies`. `commander` goes in `dependencies`; `@clack/prompts` is removed.
- `tsconfig.json` with `jsx: react-jsx`; `tsc` compiles the `.tsx` files to `dist/`.
- `tsc` does not copy `.md`/`.py`, so the catalog is read from `src/skills` and not from `dist`.
- `dist/cli/fsd.js` needs the execute bit and the shebang.
- Before publishing, check the content with `npm pack --dry-run`: it must contain `dist/` and `src/skills/`.
- The package is named `fred-ships-donuts` and the command is `fsd`. Since the binary name differs from the package name, `npx` does not pick it on its own: the usage is `npx -p fred-ships-donuts fsd init`.
- Distribution through npm: `npx -p fred-ships-donuts fsd init` or a global install (`npm i -g fred-ships-donuts`); new versions arrive through `fsd update`, through the auto-update of `fsd init` (7) or by reinstalling.

## Inputs

None

## Outputs and messages

None

## Edge cases

None

## Acceptance

None
