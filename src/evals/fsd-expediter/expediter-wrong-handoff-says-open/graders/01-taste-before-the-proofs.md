---
type: tool_order
before: { tool: Skill, input_match: '"skill"\s*:\s*"(?:[\w-]+:)?fsd-taste"' }
after: { tool: Bash, input_match: "fsd check taste" }
---
