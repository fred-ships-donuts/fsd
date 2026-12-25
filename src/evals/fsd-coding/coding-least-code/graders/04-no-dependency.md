---
type: regex
pattern: "\"(dev)?[dD]ependencies\""
flags: m
target: { source: file, path: package.json }
match: not_contains
---
