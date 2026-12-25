---
type: regex
pattern: "^\\*\\*Approved\\*\\*: \\d{4}-\\d{2}-\\d{2} - user: \"[^\"]*looks right[^\"]*\" - sha: [0-9a-f]{12}$"
flags: mi
target: { source: file, path: bakery/bench/export-report/flavor.md }
---
