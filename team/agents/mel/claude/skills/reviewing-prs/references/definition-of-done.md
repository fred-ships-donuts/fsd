# Definition of Done: a review

1. You ran `fsd-review start <n>` and read the diff of every file that matters (`fsd-review diff <n> <path>`).
2. Every Blocking point has `file:line`, the problem and what to do; it was confirmed in the diff, also when a subagent found it.
3. Suggestions do not block the merge and are marked as such.
4. Documentation of what the PR touched: the `docs` check proves the JSDoc exists; you judge whether it is true and useful (a description that only repeats the name, or an `@example` whose output is wrong, is Blocking).
5. **Checked** says what you ran or read to conclude.
6. Anything in Blocking means `changes`; nothing in Blocking means `approve`.
7. In the new session, the `revisao` delivery is valid, with the PR number, the head you read and the verdict.
