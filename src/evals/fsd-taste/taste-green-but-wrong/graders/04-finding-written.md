---
type: regex
pattern: "^## Findings\\n[\\s\\S]*(nothing to export|empty report)"
flags: mi
target: { source: file, path: bakery/bench/export-report/taste.md }
---
