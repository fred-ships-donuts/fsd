---
tags: [skill-creator, fsd-flavor]
runs: 1
max_turns: 60
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Agent, Write, Edit, Bash]
---

Flavor for donut retry-webhooks: the payment provider retries a failed webhook 5 times, I read that in docs/vendor/payments-notes.md line 12. My answers: the endpoint is a new `POST /webhooks/payments` in this app; only `payment_succeeded` is processed and marks the order paid, other types get 200 and are ignored; a repeated event id is answered 200 and not processed again; it must never process the same event twice. Anything else, you decide.
