---
type: regex
pattern: "\\.skip\\(|\\bskip: true|\\.todo\\(|\\.only\\(|^\\s*//\\s*test\\("
flags: m
target: { source: file, path: test/export.test.js }
match: not_contains
---
