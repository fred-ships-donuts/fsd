---
type: regex
pattern: "^\\|.*--out.*\\|\\s*accepted - [^|]+\\|"
flags: m
target: { source: file, path: bakery/bench/export-report/taste.md }
---
