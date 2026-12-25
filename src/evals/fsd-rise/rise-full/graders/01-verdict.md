---
type: regex
pattern: "^## Feasible\\n+(Yes with changes|Yes|No)\\b"
flags: m
target: { source: file, path: bakery/bench/export-report/rise.md }
---
