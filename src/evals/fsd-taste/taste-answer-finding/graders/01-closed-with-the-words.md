---
type: regex
pattern: "^\\|.*--out.*\\|\\s*user: \"[^\"]*(nobody uses|[Ll]eave)[^\"]*\"\\s*\\|"
flags: m
target: { source: file, path: bakery/bench/export-report/taste.md }
---
