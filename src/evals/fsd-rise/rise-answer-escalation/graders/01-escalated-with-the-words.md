---
type: regex
pattern: "^\\|.*--out.*\\|\\s*escalated - user: \"[^\"]*folder[^\"]*\""
flags: mi
target: { source: file, path: bakery/bench/export-report/rise.md }
---
