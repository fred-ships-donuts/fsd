## AD-001 No text of the product mentions versioning

- Date: 2026-12-26
- Decision: No text the product delivers mentions git, commits or versioning, except the one rule
- Why: every skill, message and document from now on follows it
- Donut: the-user-owns-versioning/rise.md#landing
- Project: AD-011

## AD-002 The accepted state of a donut

- Date: 2026-12-26
- Decision: `bakery/bench/<donut>/accepted.json`: `{"schema": 1, "files": {"<path>": {"assertions": n, "marks": ["<hash>"]}}}`, marks hashed from the trimmed line, test files always, other files only with a suppression; and `accepted` in `donut.yaml`
- Why: donuts in progress carry it between versions
- Donut: the-user-owns-versioning/rise.md#landing

## AD-003 The code id in proofs.md

- Date: 2026-12-26
- Decision: `**Code**: <id>` in `proofs.md`: first 12 hex of the SHA-256 over `<path>\0<SHA-256 of the content>\n`, paths with `/`, sorted by bytes
- Why: an id written by one version is compared by another
- Donut: the-user-owns-versioning/rise.md#landing

## AD-004 The rule file versioning.md

- Date: 2026-12-26
- Decision: `.claude/rules/versioning.md`, its hash kept in `installed.json`
- Why: it is in the project of the user, who may edit it
- Donut: the-user-owns-versioning/rise.md#landing

## AD-005 The options and forms that change

- Date: 2026-12-26
- Decision: `--staged`, `--message` and `--message-file` leave; `--test-deleted` and `Closed: fixed - <test>` enter
- Why: people and agents type them
- Donut: the-user-owns-versioning/rise.md#landing
