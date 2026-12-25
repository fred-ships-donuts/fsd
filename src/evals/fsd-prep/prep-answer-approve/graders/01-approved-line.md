---
type: regex
pattern: "^\\*\\*Approved\\*\\*: \\d{4}-\\d{2}-\\d{2} - user: \"[^\"]+\" - sha: [0-9a-f]{12}$"
flags: m
target: { source: file, path: bakery/bench/export-report/prep.md }
---
