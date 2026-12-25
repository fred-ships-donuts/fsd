---
type: regex
pattern: "^## Feasible\\n+(No\\b|Yes with changes)"
flags: m
target: { source: file, path: bakery/bench/export-report/rise.md }
---
