---
type: regex
pattern: "^\\*\\*Verdict\\*\\*: bake - .+ - sha: [0-9a-f]{12}$"
flags: mi
target: { source: file, path: bakery/bench/export-report/craving.md }
---
