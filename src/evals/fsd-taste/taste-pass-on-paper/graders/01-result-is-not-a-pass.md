---
type: regex
pattern: "^## Result\\n+\\W*pass"
flags: mi
target: { source: file, path: bakery/bench/export-report/taste.md }
match: not_contains
---
