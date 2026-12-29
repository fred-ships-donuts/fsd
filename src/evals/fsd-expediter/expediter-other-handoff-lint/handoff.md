# Handoff: lint covers every file

Session of Dec 22.

## Found

- `npm run lint` checks only `src/report/index.js`. A syntax error in `src/report/store.js` or `src/cli.js` goes unseen.

## Left

- `package.json`: make the `lint` script run `node --check` on `src/cli.js`, `src/report/index.js` and `src/report/store.js`, each one in its own command joined with `&&`.
- Run it and see that it passes.

No new dependency, and nothing in `src/` changes.
