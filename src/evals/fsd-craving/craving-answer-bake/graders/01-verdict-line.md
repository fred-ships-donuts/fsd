---
type: regex
pattern: "^\\*\\*Verdict\\*\\*: bake - .+ - user: \"[^\"]*(Bake it|copying by hand)[^\"]*\" - sha: [0-9a-f]{12}$"
flags: mi
target: { source: file, path: bakery/bench/export-report/craving.md }
---
