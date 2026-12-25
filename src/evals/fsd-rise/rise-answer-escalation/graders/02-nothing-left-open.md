---
type: regex
pattern: "\\|\\s*open\\b"
flags: mi
target: { source: file, path: bakery/bench/export-report/rise.md }
match: not_contains
---
