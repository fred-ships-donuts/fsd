---
type: regex
pattern: "^\\*\\*Verdict\\*\\*: not now - .+ - sha: [0-9a-f]{12}$"
flags: m
target: { source: file, path: bakery/fridge/export-report/craving.md }
---
