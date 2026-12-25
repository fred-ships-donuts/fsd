---
type: regex
pattern: "^\\|.*\\|\\s*(fixed - |contested - |escalated - |open)|^None - |^not run - "
flags: mi
target: { source: file, path: bakery/bench/export-report/rise.md }
---
