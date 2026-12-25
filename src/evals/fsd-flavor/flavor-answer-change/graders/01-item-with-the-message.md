---
type: regex
pattern: "\\bSHALL\\b.*already exists|already exists.*\\bSHALL\\b"
flags: m
target: { source: file, path: bakery/bench/export-report/flavor.md }
---
