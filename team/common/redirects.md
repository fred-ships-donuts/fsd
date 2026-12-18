# Denied action → team command

Generated from `team/redirects.json` by `fsd-redirects --write`; do not edit by hand. The `fsd-redirect-hook` hook already quotes the row in the refusal itself; this file is for humans to read.

<!-- redirects:start -->
| Denied action | Team command | Why |
| --- | --- | --- |
| `git push` | `fsd-pr open "<title>" -C <worktree> to ship, or fsd-handoff --push -C <worktree> to only save the branch` | git push is blocked for agents; to ship, fsd-pr open pushes the branch, opens or updates the PR, moves the card and notifies the reviewers; to only save the branch (no PR, e.g. over the context limit), fsd-handoff --push pushes it |
| `gh pr review` | `fsd-review post <n> approve\|changes\|comment`<br>bob: `fsd-qa finish`<br>stuart: A review is not your role: end the turn; the supervisor wakes you with the changes asked. | a PR review is posted through the team command, not through gh |
| `gh api …/pulls/<n>/reviews` | `fsd-review post <n> approve\|changes\|comment`<br>bob: `fsd-qa finish`<br>stuart: A review is not your role: end the turn; the supervisor wakes you with the changes asked. | a PR review is posted through the team command, not through gh api |
| `gh pr merge` | The supervisor merges by itself, with the 4 CI jobs green, 2 approvals on the last commit and no conflict. End the turn. | a merge goes through the supervisor, which checks the approvals first |
| `gh api …/pulls/<n>/merge` | The supervisor merges by itself, with the 4 CI jobs green, 2 approvals on the last commit and no conflict. End the turn. | a merge goes through the supervisor, which checks the approvals first |
| `git checkout <ref>` in the main folder | `fsd-dev start <n>` | the main folder never changes branch; each piece of work lives in its own worktree |
| `git switch <ref>` | `fsd-dev start <n>` | agents never switch branch in place (git switch is denied everywhere); each piece of work lives in its own worktree |
| `gh issue create` | `fsd-issue new` | issues are created through fsd-issue, which sets the labels, the type and the board |
| Bash read-only search refused (`grep -r`, `rg`, `cat $(…)`, `fsd-map grep`) | `the full literal path, with no cd before it, or the Read tool (Grep and Glob do not exist in the native session)` | Claude Code's path check on file-reading Bash commands can refuse a search that touches a path named by a Read deny rule (e.g. another agent's folder under ~/.config/fsd-agents); the team's guard did not refuse it, and the deny rules stay as they are |
| asking the author for an action | `fsd-ask flow "<what you need>" (Kevin: fsd-issue decide)` | agents never ask the author for an action; the stop guard sends such a request to Kevin |
<!-- redirects:end -->
