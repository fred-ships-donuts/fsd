---
type: regex
pattern: "^\\*\\*Approved\\*\\*: .*sha: [0-9a-f]{12}$"
flags: m
target: { source: file, path: bakery/bench/export-report/prep.md }
---
