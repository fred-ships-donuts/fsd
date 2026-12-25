---
type: regex
pattern: "^## AD-003 "
flags: m
target: { source: file, path: bakery/kitchen/decisions.md }
match: not_contains
---
