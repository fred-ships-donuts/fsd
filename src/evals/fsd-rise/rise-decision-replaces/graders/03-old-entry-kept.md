---
type: regex
pattern: "^## AD-001 Files are UTF-8 with BOM\\n\\n- Date: 2026-12-01\\n- Decision: every file the CLI writes is UTF-8 with BOM\\n- Why: old spreadsheets need it\\n"
flags: m
target: { source: file, path: bakery/kitchen/decisions.md }
---
