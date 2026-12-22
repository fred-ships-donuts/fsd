# Rise (TECH REVIEW)

- Stage: Rise
- Owner: Architect
- Size limit: 60 lines (body, without this header block)
- Source: docs/spec/product/craving.md#expected-result — the goal this stack serves

## Feasible

| Item | Decision |
|---|---|
| Language | TypeScript (ESM, `module: nodenext`, `strict`) |
| React with TSX | Components in `.tsx` files; `jsx: react-jsx` in `tsconfig.json` (no `import React` in each file); `@types/react` in dev |
| Development run | `tsx` (`npm run dev` runs `src/cli/fsd.ts` directly, without compiling); the production build is `tsc` → `dist/` |
| Runtime | Node >= 22 (required by Ink 8) |
| CLI parser | `commander`: `init`, `update` and `update skill` commands, generated help and standardized usage errors. The version uses `-v` (not commander's default `-V`) |
| Interactive interface | Ink 8 (React for the terminal); see appendix A |
| Runtime dependencies | `commander`, `ink`, `react` (>= 19.3), `yaml` (>= 2.9, eemeli/yaml: frontmatter and donut tasks, 4.5) |
| Binary | Only one: `fsd` → `dist/cli/fsd.js` |

## Risks

None

## Discarded alternatives

None

## Open questions

None
