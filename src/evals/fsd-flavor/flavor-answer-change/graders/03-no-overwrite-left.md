---
type: regex
pattern: "^\\|.*already exists.*\\|\\s*overwrite it"
flags: mi
target: { source: file, path: bakery/bench/export-report/flavor.md }
match: not_contains
---
