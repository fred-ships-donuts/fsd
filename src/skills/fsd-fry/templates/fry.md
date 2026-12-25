# Fry (TASK)

- Stage: Fry
- Owner: Dev
- Size limit: 30 lines (body, without this header block)
- Source: inside `description` (see below)

A task is a `fry/<NN>-<slug>.yaml` of a donut folder, created by `fsd fry add`. No new yaml field. The `Source` lives inside the `description` text and points to one Prep delivery item: `prep.md#1-<title-slug>`. A generic link such as "see SPEC" is not allowed: always a path plus an anchor.

```yaml
title: <title>
status: pending
description: |
  Source: <path>#<anchor> — <what it says, one line>
  Do: <what to change, in one or two lines>
  Done when: <what can be checked on the real app>
```
